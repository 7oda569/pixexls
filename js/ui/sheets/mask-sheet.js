// Mask + background-removal panel for the active layer.
import { t } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';
import { maskThumbnail } from '../../engines/mask-engine.js';

export function maskSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('mask'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const mask = layer.mask;
  const cfg = store.toolSettings.wand;
  const thumb = mask && mask.ops.length ? maskThumbnail(layer) : '';
  const html = `
    <div class="group">
      <h3>${t('bgRemove')}</h3>
      <div class="row">
        ${thumb ? `<img class="layer-thumb" src="${thumb}" alt="">` : ''}
        <span class="small-note">${t('bgSeed')} / ${t('bgEdges')}</span>
      </div>
      ${slider({ id: 'bg-tol', label: t('tolerance'), value: cfg.tolerance, min: 4, max: 120 })}
      ${slider({ id: 'bg-feather', label: t('feather'), value: cfg.feather, min: 0, max: 12 })}
      <div class="row wrap">
        <button class="chip" id="bg-edges">${t('bgEdges')}</button>
        <button class="chip" id="bg-point">${t('bgSeed')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${t('mask')}</h3>
      <div class="row wrap">
        <button class="chip ${store.maskEditing ? 'on' : ''}" id="mk-edit">${t('editMask')}</button>
        <button class="chip" id="mk-add">${t('addMask')}</button>
        <button class="chip" id="mk-invert">${t('invertMask')}</button>
        <button class="chip" id="mk-reset">${t('resetMask')}</button>
        <button class="chip" id="mk-remove">${t('removeMask')}</button>
      </div>
      <p class="small-note">${t('maskHint')}</p>
    </div>`;
  function bind(root) {
    bindSlider(root, 'bg-tol', (v) => { store.toolSettings.wand.tolerance = v; });
    bindSlider(root, 'bg-feather', (v) => { store.toolSettings.wand.feather = v; });
    root.querySelector('#bg-edges').addEventListener('click', async () => {
      const res = await store.removeBackground({ mode: 'edges' });
      store.bus.emit('toast', res.ok ? 'bgDone' : (res.reason || 'bgNothing'));
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
    root.querySelector('#bg-point').addEventListener('click', () => {
      store.setTool('wand');
      store.bus.emit('toast', 'bgSeed');
    });
    root.querySelector('#mk-edit').addEventListener('click', () => {
      if (!layer.mask) { store.bus.emit('toast', 'maskNeeded'); return; }
      store.setMaskEditing(!store.maskEditing);
      if (store.maskEditing) store.setTool('brush');
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
    root.querySelector('#mk-add').addEventListener('click', () => { store.addMask(); root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true })); });
    root.querySelector('#mk-invert').addEventListener('click', () => { store.invertMask(); root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true })); });
    root.querySelector('#mk-reset').addEventListener('click', () => { store.resetMask(); root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true })); });
    root.querySelector('#mk-remove').addEventListener('click', () => { store.removeMask(); root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true })); });
  }
  return { title: t('mask'), html, bind };
}
