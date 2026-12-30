// Improvement suggestions and result review (reqs 24 and 25). The analysis produces numbers; this
// panel turns them into decisions with a button that changes the design, then measures again so the
// person sees whether it helped, and can take it back.
import { getLang } from '../../core/i18n.js';
import { suggestImprovements, measureDesign, metricSnapshot, reviewChange } from '../../engines/improvements.js';

export function improvementsSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let lastResult = null;
  let lastApplied = null;

  const html = `
    <div class="group">
      <h3>${L('اقتراحات مبنية على أرقام التصميم', 'Suggestions built on the design’s own numbers')}</h3>
      <p class="small-note">${L('كل اقتراح جاي من قياس على بكسلات التصميم، ومعاه الزرار اللي بينفّذه. بعد التنفيذ بيتقاس تاني، وبتشوف قبل/بعد وترجّع بضغطة.', 'Every suggestion comes from a measurement of the design’s pixels and carries the button that does it. After applying, it is measured again: you see before and after, and can take it back in one tap.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="imp-run">${L('اقترح من جديد', 'Suggest again')}</button>
      </div>
      <div id="imp-list" style="margin-top:10px"></div>
      <div class="small-note" id="imp-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="imp-review-group" hidden>
      <h3>${L('مراجعة النتيجة', 'Result review')}</h3>
      <div id="imp-review"></div>
    </div>`;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function renderReview(root) {
    const group = root.querySelector('#imp-review-group');
    const host = root.querySelector('#imp-review');
    if (!group || !host) return;
    if (!lastApplied) { group.hidden = true; return; }
    group.hidden = false;
    const rows = lastApplied.rows;
    const head = `<div class="small-note" style="margin-bottom:6px">${esc(lastApplied.title)} — ${L('القِياس بعد التنفيذ', 'measured after applying')}</div>`;
    if (!rows.length) {
      host.innerHTML = `${head}<p class="small-note">${L('الأرقام ما اتغيرتش قياسًا. لو ده مش اللي متوقع، التغيير ممكن يكون تحت حد القياس (%١ أو ٠٫١ تباين).', 'The numbers did not change measurably. If that is unexpected, the change may be under the measurement step (1% or 0.1 contrast).')}</p>
        <div class="row wrap" style="gap:6px"><button class="btn" id="imp-revert">${L('رجّع', 'Revert')}</button></div>`;
    } else {
      // «قبل» and «بعد» in words, and the verdict in words too: in a right-to-left row an arrow
      // between two numbers flips, and colour alone is not a reading.
      const cells = rows.map((r) => `
        <li>
          <span>${esc(ar ? r.ar : r.en)}</span>
          <span class="small-note">${L('قبل', 'before')} <span dir="ltr">${r.from}${r.unit}</span> · ${L('بعد', 'after')} <span dir="ltr"><b>${r.to}${r.unit}</b></span> · <span style="color:${r.better ? 'var(--ok)' : 'var(--danger)'}"><span dir="ltr">${r.delta > 0 ? '+' : ''}${r.delta}${r.unit}</span> ${r.better ? L('أحسن', 'better') : L('أوحش', 'worse')}</span></span>
        </li>`).join('');
      const better = rows.filter((r) => r.better).length;
      host.innerHTML = `${head}<ul class="list-plain">${cells}</ul>
        <div class="small-note">${L(`${better} من ${rows.length} مؤشر اتحسّن.`, `${better} of ${rows.length} indicators improved.`)}</div>
        <div class="row wrap" style="gap:6px;margin-top:8px"><button class="btn" id="imp-revert">${L('رجّع التغيير', 'Revert the change')}</button></div>`;
    }
    host.querySelector('#imp-revert')?.addEventListener('click', () => {
      const ok = store.undo();
      const state = root.querySelector('#imp-state');
      if (state) state.textContent = ok ? L('اترجّع التغيير.', 'The change was reverted.') : L('مفيش حاجة أرجّعها.', 'Nothing to revert.');
      lastApplied = null;
      render(root);
    });
  }

  function render(root) {
    const list = root.querySelector('#imp-list');
    const state = root.querySelector('#imp-state');
    lastResult = suggestImprovements(store);
    if (!lastResult || !lastResult.ok) {
      if (list) list.innerHTML = `<p class="small-note">${L('مش قادر أحلّل التصميم دلوقتي (مستند فاضي؟).', 'Could not analyse the design right now (empty document?).')}</p>`;
      return lastResult;
    }
    const items = lastResult.suggestions;
    if (!items.length) {
      const m = lastResult.metrics;
      list.innerHTML = `<p class="small-note">${L(`مفيش اقتراح دلوقتي. المقاس: ظل ${m.shadows}% · وسط ${m.midtones}% · ضوء ${m.highlights}% · تشبع ${m.saturation}% · حرارة ${m.temperature} · أقرب لونين ${m.closestContrast ?? '—'}:1.`, `No suggestions right now. Measured: shadow ${m.shadows}% · mid ${m.midtones}% · highlight ${m.highlights}% · saturation ${m.saturation}% · temperature ${m.temperature} · closest two colours ${m.closestContrast ?? '—'}:1.`)}</p>`;
      return lastResult;
    }
    list.innerHTML = items.map((s, i) => `
      <div class="group" style="margin-top:8px;border:1px solid var(--line);border-radius:12px;padding:10px">
        <div style="font-weight:600">${esc(ar ? s.titleAr : s.titleEn)}</div>
        <p class="small-note" style="margin:6px 0">${esc(ar ? s.whyAr : s.whyEn)}</p>
        ${s.apply
          ? `<button class="btn primary" data-imp-apply="${i}">${esc(ar ? s.actionAr : s.actionEn)}</button>`
          : `<button class="btn" disabled aria-disabled="true">${esc(ar ? s.actionAr : s.actionEn)}</button>
             <div class="small-note">${L('الإضافة دي مش مبنية لسه — مسجّلة في قايمة «لسه» ومش بتدّعي إنها شغالة.', 'This addition is not built yet — it sits on the honest “not yet” list and claims nothing.')}</div>`}
      </div>`).join('');
    list.querySelectorAll('[data-imp-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = items[Number(btn.dataset.impApply)];
        if (!s || !s.apply) return;
        const before = lastResult.metrics;
        let res = null;
        try { res = s.apply(); } catch (err) { res = { ok: false, reason: String(err && err.message || err) }; }
        if (!res || !res.ok) {
          if (state) state.textContent = L(`مش عارف أنفّذ: ${res?.reason || 'سبب غير معروف'}.`, `Could not apply: ${res?.reason || 'unknown reason'}.`);
          return;
        }
        const after = metricSnapshot(measureDesign(store));
        const rows = reviewChange(before, after);
        lastApplied = { title: ar ? s.titleAr : s.titleEn, rows };
        if (state) state.textContent = L(`اتنفّذ على «${res.target}».`, `Applied to “${res.target}”.`);
        renderReview(root);
        render(root);
      });
    });
    return lastResult;
  }

  function bind(root) {
    render(root);
    root.querySelector('#imp-run')?.addEventListener('click', () => { render(root); });
  }

  return { title: L('اقتراحات ومراجعة النتيجة', 'Suggestions and result review'), html, bind };
}
