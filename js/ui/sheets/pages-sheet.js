// Pages panel — several designs in one project, each with its own layers. The page you edit keeps
// its layers in the document, so nothing else in the editor needs to know pages exist.
import { getLang } from '../../core/i18n.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function pagesSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);

  const html = `
    <div class="group">
      <div class="row wrap" style="gap:6px">
        <button class="btn primary" id="pg-add">${L('صفحة جديدة', 'New page')}</button>
        <button class="btn" id="pg-dup">${L('انسخ الحالية', 'Duplicate this page')}</button>
      </div>
      <p class="small-note">${L('كل صفحة بطبقاتها ومجموعاتها. التبديل بيحفظ الصفحة اللي عليها الدور.', 'Each page has its own layers and groups. Switching saves the page you were on.')}</p>
    </div>
    <div class="group">
      <h3>${L('الصفحات', 'Pages')}</h3>
      <div id="pg-list"></div>
    </div>`;

  const bind = (root) => {
    const list = root.querySelector('#pg-list');
    const paint = () => {
      const pages = store.ensurePages();
      const active = store.doc.activePage || 0;
      list.innerHTML = pages.map((p, i) => `
        <div class="row wrap" style="gap:6px;align-items:center;margin:6px 0;border:1px solid ${i === active ? 'var(--accent)' : 'var(--line)'};border-radius:10px;padding:8px">
          <strong style="min-width:26px;text-align:center">${i + 1}</strong>
          <span style="flex:1;min-width:120px">${esc(p.name)}${i === active ? ` · ${L('مفتوحة', 'open')}` : ''}<br><span class="small-note">${(p.layers || []).length} ${L('طبقة', 'layers')}</span></span>
          ${i === active ? '' : `<button class="btn" data-open="${i}">${L('افتح', 'Open')}</button>`}
          <button class="btn" data-up="${i}" ${i === 0 ? 'disabled' : ''} title="${L('طلّعها فوق', 'Move up')}">↑</button>
          <button class="btn" data-down="${i}" ${i === pages.length - 1 ? 'disabled' : ''} title="${L('نزّلها تحت', 'Move down')}">↓</button>
          <button class="btn" data-copy="${i}" title="${L('انسخ الصفحة دي', 'Duplicate this page')}">${L('انسخ', 'Copy')}</button>
          <button class="btn" data-rename="${i}">${L('اسم', 'Rename')}</button>
          <button class="btn danger" data-del="${i}" ${pages.length <= 1 ? 'disabled' : ''}>${L('احذف', 'Delete')}</button>
        </div>`).join('');
      list.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => { store.switchPage(Number(b.dataset.open)); paint(); }));
      list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const out = store.deletePage(Number(b.dataset.del));
        if (!out.ok && out.reason === 'lastPage') {
          const note = root.querySelector('#pg-note') || document.createElement('div');
          note.id = 'pg-note';
          note.className = 'small-note';
          note.textContent = L('مش ممكن تمسح آخر صفحة.', 'You cannot delete the last page.');
          list.appendChild(note);
        }
        paint();
      }));
      list.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
        const out = store.movePage(Number(b.dataset.up), -1);
        if (!out.ok) store.bus.emit('toast', out.reason || 'noPage');
        paint();
      }));
      list.querySelectorAll('[data-down]').forEach((b) => b.addEventListener('click', () => {
        const out = store.movePage(Number(b.dataset.down), 1);
        if (!out.ok) store.bus.emit('toast', out.reason || 'noPage');
        paint();
      }));
      list.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => {
        const out = store.duplicatePage(Number(b.dataset.copy));
        store.bus.emit('toast', out.ok ? 'pageDuplicated' : (out.reason || 'noPage'), out.ok);
        paint();
      }));
      list.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', () => {
        const idx = Number(b.dataset.rename);
        const name = window.prompt(L('اسم الصفحة', 'Page name'), store.ensurePages()[idx].name);
        if (name) store.renamePage(idx, name);
        paint();
      }));
    };
    root.querySelector('#pg-add')?.addEventListener('click', () => { store.addPage({}); paint(); });
    root.querySelector('#pg-dup')?.addEventListener('click', () => {
      const out = store.duplicatePage();
      store.bus.emit('toast', out.ok ? 'pageDuplicated' : (out.reason || 'noPage'), out.ok);
      paint();
    });
    paint();
  };

  return { title: L('الصفحات', 'Pages'), html, bind };
}
