// Performance budgets panel (req. 257): what the app promises, what it measured right now, and where.
import { getLang } from '../../core/i18n.js';
import { BUDGETS, measure, evaluate } from '../../engines/perf-budget.js';

export function perfSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const html = `
    <div class="group">
      <h3>${L('ميزانيات الأداء', 'Performance budgets')}</h3>
      <p class="small-note">${L('الأرقام دي متقاسة في المتصفح اللي إنت شغال عليه دلوقتي — مش منقولة من جهاز تاني. أي رقم فوق الحد بيطلع أحمر، وأي رقم مش مقاس بيقول ليه.', 'These numbers are measured in the browser you are using right now, not copied from another machine. A number over its budget is red, and a number that cannot be measured says why.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="pf-run">${L('اقيس دلوقتي', 'Measure now')}</button>
      </div>
      <div class="small-note" id="pf-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><ul class="list-plain" id="pf-list"></ul></div>`;

  function render(root, rows) {
    const list = root.querySelector('#pf-list');
    if (!list) return;
    list.innerHTML = rows.map((r) => {
      const state = r.value === null
        ? `<span class="small-note">${L('مش مقاس في المتصفح ده', 'not measurable here')}</span>`
        : `<span class="badge ${r.pass ? 'ok' : 'wip'}" dir="ltr">${r.value} ${esc(r.unit)} / ${r.limit}</span>`;
      return `<li><span><b>${esc(r.label)}</b><br><span class="small-note">${esc(r.why)}</span></span>${state}</li>`;
    }).join('');
  }

  function bind(root) {
    const run = () => {
      const values = measure();
      const rows = evaluate(values);
      render(root, rows);
      const bad = rows.filter((r) => r.pass === false);
      const state = root.querySelector('#pf-state');
      if (state) state.textContent = bad.length
        ? L(`${bad.length} ميزانية فوق الحد: ${bad.map((b) => b.label).join(' · ')}`, `${bad.length} over budget: ${bad.map((b) => b.label).join(' · ')}`)
        : L(`كل الميزانيات جوّه الحد (${rows.filter((r) => r.pass === true).length} مقاسة).`, `All budgets within limits (${rows.filter((r) => r.pass === true).length} measured).`);
    };
    root.querySelector('#pf-run').addEventListener('click', run);
    run();
  }

  return { title: L('ميزانيات الأداء', 'Performance budgets'), html, bind };
}
