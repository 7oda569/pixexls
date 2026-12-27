// Projects panel: every project saved in IndexedDB, with open / delete and a new-document entry.
import { t } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';

export function projectsSheet(store, handlers) {
  const html = `
    <div class="row wrap">
      <button class="btn primary" id="proj-new">${t('newDoc')}</button>
      <button class="btn" id="proj-save">${t('save')}</button>
    </div>
    <div id="proj-list"><p class="small-note">…</p></div>`;

  async function bind(root) {
    const listEl = root.querySelector('#proj-list');
    const render = async () => {
      let items = [];
      try { items = await store.listProjects(); } catch (err) { console.error(err); }
      if (!items.length) {
        listEl.innerHTML = `<p class="small-note">${t('emptyProjects')}</p>`;
        return;
      }
      listEl.innerHTML = `<ul class="list-plain">${items.map((p) => `
        <li data-id="${p.id}">
          <span style="display:flex;gap:8px;align-items:center;min-width:0">
            ${p.thumb ? `<img src="${p.thumb}" alt="" style="width:30px;height:30px;border-radius:6px;object-fit:contain;background:#151311">` : ''}
            <span style="min-width:0">
              <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
              <span class="mono" style="color:var(--muted)">${p.width}×${p.height} · ${new Date(p.updatedAt).toLocaleString()}</span>
            </span>
          </span>
          <span style="display:flex;gap:4px">
            <button class="chip" data-open="${p.id}">${t('open')}</button>
            <button class="chip" data-del="${p.id}">${t('delete')}</button>
          </span>
        </li>`).join('')}</ul>`;
      listEl.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => handlers.openProject(b.dataset.open)));
      listEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm(t('confirmDeleteProject'))) return;
        await store.deleteProject(b.dataset.del);
        render();
      }));
    };
    root.querySelector('#proj-new').addEventListener('click', () => handlers.newDocument());
    root.querySelector('#proj-save').addEventListener('click', () => handlers.saveNow());
    await render();
  }
  return { title: t('projects'), html, bind };
}
