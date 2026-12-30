// Consistency audit panel (req. 350): the app checks its own surface and shows what it found, with
// the count and where. Nothing is hidden and nothing is "fixed" behind the person's back.
import { getLang } from '../../core/i18n.js';
import { auditSurface } from '../../engines/consistency-audit.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
export function consistencySheet({ menuItems = [], knownSheets = [] } = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <h3>${L('تدقيق الاتساق', 'Consistency audit')}</h3>
      <p class="small-note">${L('البرنامج بيفحص واجهته بنفسه: معرّفات مكررة، صفوف قائمة بتفتح لا شيء، نصوص مش مترجمة، عناصر من غير اسم، وكلمة واحدة بأكتر من شكل.', 'The app checks its own surface: duplicate ids, menu rows that open nothing, untranslated strings, controls without a name, and one idea written two ways.')}</p>
      <div class="row wrap" style="gap:6px">
        <button class="btn primary" id="cs-run">${L('افحص دلوقتي', 'Run the audit')}</button>
      </div>
      <div class="small-note" id="cs-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="cs-out-group" hidden>
      <h3>${L('النتيجة', 'Result')}</h3>
      <div class="small-note" id="cs-summary"></div>
      <div class="list-plain" id="cs-list"></div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#cs-state');
    const outGroup = root.querySelector('#cs-out-group');
    const summary = root.querySelector('#cs-summary');
    const list = root.querySelector('#cs-list');

    const run = () => {
      const res = auditSurface({ root: document, menuItems, knownSheets });
      outGroup.hidden = false;
      if (summary) {
        summary.textContent = res.ok
          ? L(`مفيش مشكلة عالية: ${res.total} ملاحظة إجمالًا.`, `No high-severity problem: ${res.total} notes in total.`)
          : L(`${res.high} مشكلة عالية · ${res.total} ملاحظة.`, `${res.high} high-severity · ${res.total} notes.`);
      }
      if (list) {
        list.innerHTML = res.findings.map((f) => {
          const items = f.items.slice(0, 6).map((it) => {
            if (typeof it === 'string') return it;
            if (it.id && it.count) return `${it.id} ×${it.count}`;
            if (it.kind) return `${esc(it.kind)} (${esc(it.label)})`;
            if (it.word) return `${it.word} → ${it.keep}`;
            return `${it.tag || ''} ${it.id || it.cls || ''}`.trim();
          }).join(' · ');
          return `<li><span>${ar ? f.ar : f.en}</span><span class="small-note">${f.items.length}${items ? ` — ${items}` : ''}</span></li>`;
        }).join('');
      }
      if (state) state.textContent = L('الفحص بيشتغل على اللي على الشاشة دلوقتي — افتح لوحة تانية وأعد الفحص عشان تشملها.', 'The audit reads what is on screen now — open another panel and run it again to include it.');
    };
    root.querySelector('#cs-run')?.addEventListener('click', run);
    run();
  }
  return { title: L('تدقيق الاتساق', 'Consistency audit'), html, bind };
}
