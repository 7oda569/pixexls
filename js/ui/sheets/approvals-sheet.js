// Approvals panel (req. 100): how much review each category needs, and the record of every
// decision taken. The log is the answer to "what did the assistant change, and did I agree?"
import { t, getLang } from '../../core/i18n.js';
import { CATEGORIES, LEVELS, getPolicy, setLevel, clearLog, summary } from '../../engines/approvals.js';

const when = (ms) => {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function approvalsSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const policy = getPolicy();
  const stats = summary();

  const html = `
    <div class="group">
      <h3>${L('مستوى المراجعة', 'Review level')}</h3>
      <p class="small-note">${L('«راجعني دايمًا» = كل اقتراح بيستنى موافقتك. «راجع الخطير بس» = الاقتراحات اللي بتغيّر صورة أو تخفي/تحذف طبقة هي اللي بتستنى، والبسيطة بتتطبّق على طول. الحذف والإخفاء بيتستنوا في الحالتين.', '"Always review" means every proposal waits for you. "Risky only" lets simple changes through and still stops anything that replaces an image or hides/deletes a layer.')}</p>
      ${CATEGORIES.map((c) => `
        <div class="row wrap" style="gap:6px;align-items:center;margin-top:6px">
          <strong style="flex:1;min-width:110px;font-size:12px">${ar ? c.ar : c.en}</strong>
          ${LEVELS.map((lv) => `<button class="chip ${policy.levels[c.id] === lv.id ? 'on' : ''}" data-cat="${c.id}" data-level="${lv.id}">${ar ? lv.ar : lv.en}</button>`).join('')}
        </div>`).join('')}
      <div class="small-note" id="ap-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('سجل الموافقات', 'Approval log')} · ${stats.total}</h3>
      <p class="small-note">${L(`اتطبّق ${stats.applied} · اترفض ${stats.declined} — آخر ٦٠ قرار.`, `${stats.applied} applied · ${stats.declined} declined — last 60 decisions.`)}</p>
      ${policy.log.length ? `<div class="list-plain" id="ap-log">${policy.log.map((r) => `
        <li>
          <span>${when(r.at)} · ${r.title || '—'} <span class="small-note">(${r.rows} ${L('صف', 'rows')})</span></span>
          <span class="small-note" style="color:${r.decision === 'applied' ? 'var(--ok)' : 'var(--muted)'}">${r.decision === 'applied' ? L('اتطبّق', 'applied') : L('اترفض', 'declined')}</span>
        </li>`).join('')}</div>` : `<p class="small-note">${L('مفيش قرارات لسه. أي «طبّق المحدد» أو «ارفض الكل» بيتكتب هنا.', 'No decisions yet. Every "Apply selected" or "Decline all" is written here.')}</p>`}
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="ap-clear">${L('امسح السجل', 'Clear the log')}</button>
      </div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#ap-state');
    root.querySelectorAll('[data-cat][data-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const out = setLevel(btn.dataset.cat, btn.dataset.level);
        if (!out.ok) return;
        root.querySelectorAll(`[data-cat="${btn.dataset.cat}"]`).forEach((b) => b.classList.toggle('on', b.dataset.level === btn.dataset.level));
        if (state) state.textContent = L('اتحفظ — القرار ده بيتطبّق على الاقتراحات الجاية.', 'Saved — this applies to the next proposals.');
      });
    });
    root.querySelector('#ap-clear')?.addEventListener('click', () => {
      clearLog();
      if (state) state.textContent = L('السجل اتمسح. المستويات زي ما هي.', 'The log is cleared. The levels are unchanged.');
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
  }
  return { title: t('approvalsTitle') || L('الموافقات', 'Approvals'), html, bind };
}
