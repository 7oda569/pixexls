// Decision records panel (req. 266): each choice with what forced it, what was rejected and what it
// costs. Same text as docs/adr — the data module is the single source for both.
import { getLang } from '../../core/i18n.js';
import { ADRS, search, counts } from '../../engines/adr.js';

export function adrSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  let query = '';
  let status = 'all';

  const html = `
    <div class="group">
      <h3>${L('سجل القرارات الهندسية', 'Architecture decisions')}</h3>
      <p class="small-note">${L('كل قرار هنا اتاخد فعلًا في المشروع: إيه اللي فرضه، إيه اللي اترفض، وإيه تمنه. القرار اللي من غير تمن مكتوب مش قرار — ده أمنية.', 'Every decision here was actually taken: what forced it, what was rejected, and what it costs. A decision with no cost is a wish.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="adr-q" placeholder="${L('دوّر بكلمة: ثيم · أمان · إضافات · توكنز', 'Search: theme · security · plugins · tokens')}">
        <button class="btn" data-adr-status="all">${L('الكل', 'All')}</button>
        <button class="btn" data-adr-status="accepted">${L('مقبول', 'Accepted')}</button>
        <button class="btn" data-adr-status="superseded">${L('مستبدل', 'Superseded')}</button>
      </div>
      <div class="small-note" id="adr-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="adr-list"></div></div>`;

  const STATUS = { accepted: ['مقبول', 'Accepted'], superseded: ['مستبدل', 'Superseded'], rejected: ['مرفوض', 'Rejected'] };

  function render(root) {
    const list = root.querySelector('#adr-list');
    if (!list) return;
    let rows = search(query);
    if (status !== 'all') rows = rows.filter((a) => a.status === status);
    const c = counts(ADRS);
    const state = root.querySelector('#adr-state');
    if (state) state.textContent = L(`${rows.length} قرار من ${ADRS.length} · مقبول ${c.accepted || 0}`, `${rows.length} of ${ADRS.length} decisions · ${c.accepted || 0} accepted`);
    if (!rows.length) {
      list.innerHTML = `<p class="small-note">${L('مفيش قرار بالكلمة دي.', 'No decision matches that word.')}</p>`;
      return;
    }
    list.innerHTML = rows.map((a) => `
      <div class="group" data-adr="${esc(a.id)}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px">
        <div class="row" style="gap:6px;align-items:baseline">
          <span class="mono small-note" dir="ltr">${esc(a.id)}</span>
          <b style="flex:1;min-width:0">${esc(a.title)}</b>
          <span class="badge ok">${esc(ar ? (STATUS[a.status] || [a.status])[0] : (STATUS[a.status] || [null, a.status])[1])}</span>
          ${a.supersedes ? `<span class="small-note">${L('بيستبدل', 'supersedes')} <span dir="ltr">${esc(a.supersedes)}</span></span>` : ''}
          <span class="small-note mono" dir="ltr">${esc(a.date)}</span>
        </div>
        <div class="small-note" style="margin-top:6px"><b>${L('السياق', 'Context')}:</b> ${esc(a.context)}</div>
        <div class="small-note" style="margin-top:4px"><b>${L('القرار', 'Decision')}:</b> ${esc(a.decision)}</div>
        <div class="small-note" style="margin-top:4px"><b>${L('البديل المرفوض', 'Rejected alternative')}:</b> ${esc(a.alternatives)}</div>
        <div class="small-note" style="margin-top:4px"><b>${L('التمن', 'Cost')}:</b> ${esc(a.cost)}</div>
      </div>`).join('');
  }

  function bind(root) {
    render(root);
    const input = root.querySelector('#adr-q');
    input?.addEventListener('input', () => { query = input.value; render(root); });
    root.querySelectorAll('[data-adr-status]').forEach((b) => b.addEventListener('click', () => {
      status = b.dataset.adrStatus;
      root.querySelectorAll('[data-adr-status]').forEach((x) => x.classList.toggle('primary', x === b));
      render(root);
    }));
  }

  return { title: L('سجل القرارات الهندسية', 'Architecture decisions'), html, bind };
}
