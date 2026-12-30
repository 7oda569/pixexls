// API contract panel (req. 270): what each module promises, and a live check that the promise still
// matches the module's real exports.
import { getLang } from '../../core/i18n.js';
import { CONTRACTS, verifyAll, search } from '../../engines/api-contract.js';

export function apiContractSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  let query = '';

  const html = `
    <div class="group">
      <h3>${L('عقود الواجهات البرمجية', 'API contracts')}</h3>
      <p class="small-note">${L('كل موديول بيوعد مين بإيه. الزرار بيتحقق من كل وعد مقابل الدوال اللي الموديول بيصدّرها فعلًا في البناء ده — مش نسخة في وثيقة.', 'What each module promises. The button checks every promise against the exports the module really has in this build — not a copy in a document.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="ac-q" placeholder="${L('دوّر: store · توكنز · إضافات', 'Search: store · tokens · plugins')}">
        <button class="btn primary" id="ac-check">${L('تحقّق من كل العقود', 'Check every contract')}</button>
      </div>
      <div class="small-note" id="ac-state" role="status" aria-live="polite"></div>
      <p class="small-note" id="ac-limit" style="margin-top:6px">${L('الحد: الزرار بيتأكد إن كل اسم موجود في الموديول — مش إن الدالة بتعمل الصح. السلوك نفسه محمي باختبارات تلقائية على المنشور.', 'Limit: the button proves every name exists in the module — not that the function does the right thing. Behaviour itself is guarded by automated tests against the published site.')}</p>
    </div>
    <div class="group"><div id="ac-list"></div></div>`;

  function render(root, results = null) {
    const list = root.querySelector('#ac-list');
    if (!list) return;
    const rows = search(query);
    const byModule = new Map((results || []).map((r) => [r.module, r]));
    list.innerHTML = rows.map((c) => {
      const r = byModule.get(c.module);
      const badge = !r ? '' : r.ok
        ? `<span class="badge ok">${L('مطابق', 'matches')}</span>`
        : `<span class="badge wip">${L('ناقص', 'missing')}: ${esc(r.missing.join(', '))}</span>`;
      return `<div class="group" data-ac="${esc(c.module)}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px">
        <div class="row" style="gap:6px;align-items:baseline">
          <b class="mono" dir="ltr" style="flex:1;min-width:0">${esc(c.module)}</b>${badge}
        </div>
        <div class="small-note" style="margin-top:4px">${esc(c.what)}</div>
        <div class="small-note mono" dir="ltr" style="margin-top:4px;font-size:10px">${esc(c.exports.join(' · '))}</div>
        <div class="small-note" style="margin-top:4px"><b>${L('الوعد', 'The promise')}:</b> ${esc(c.stable)}</div>
      </div>`;
    }).join('') || `<p class="small-note">${L('مفيش موديول بالكلمة دي.', 'No module matches that.')}</p>`;
  }

  function bind(root) {
    render(root);
    const input = root.querySelector('#ac-q');
    input?.addEventListener('input', () => { query = input.value; render(root); });
    root.querySelector('#ac-check').addEventListener('click', async () => {
      const state = root.querySelector('#ac-state');
      if (state) state.textContent = L('بنتحقق…', 'Checking…');
      const results = await verifyAll();
      render(root, results);
      const bad = results.filter((r) => !r.ok);
      if (state) state.textContent = bad.length
        ? L(`${bad.length} عقد مش مطابق: ${bad.map((b) => b.module).join(' · ')}`, `${bad.length} contracts do not match: ${bad.map((b) => b.module).join(' · ')}`)
        : L(`كل العقود مطابقة (${results.length} موديول · ${results.reduce((n, r) => n + r.checked, 0)} دالة).`, `All contracts match (${results.length} modules · ${results.reduce((n, r) => n + r.checked, 0)} exports).`);
    });
  }

  return { title: L('عقود الواجهات البرمجية', 'API contracts'), html, bind };
}
