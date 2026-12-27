// Perspective panel — drag four corners over the photo, then straighten it.
import { t } from '../../core/i18n.js';

export function perspectiveSheet(store) {
  const layer = store.active;
  const active = !!store.persp;
  const html = `
    <div class="group">
      <h3>${t('perspective')}</h3>
      <p class="small-note">${t('perspHint')}</p>
      <div class="row wrap">
        <button class="chip" id="ps-start">${t('perspStart')}</button>
        <button class="chip" id="ps-apply">${t('perspApply')}</button>
        <button class="chip" id="ps-cancel">${t('cancel')}</button>
      </div>
      <p class="small-note">${active ? t('perspActive') : ''}</p>
    </div>`;
  function bind(root) {
    root.querySelector('#ps-start').addEventListener('click', () => {
      const res = store.startPerspective();
      if (!res.ok) { store.bus.emit('toast', res.reason || 'noLayer'); return; }
      store.setTool('persp');
      store.bus.emit('toast', 'perspDrag');
    });
    root.querySelector('#ps-apply').addEventListener('click', () => {
      const res = store.applyPerspective();
      store.bus.emit('toast', res.ok ? 'perspDone' : (res.reason || 'perspFailed'));
      if (res.ok) { store.setTool('move'); root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true })); }
    });
    root.querySelector('#ps-cancel').addEventListener('click', () => {
      store.cancelPerspective();
      store.setTool('move');
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
  }
  return { title: t('perspective'), html, bind };
}
