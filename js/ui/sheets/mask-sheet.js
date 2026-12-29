// Mask + background-removal panel for the active layer.
import { t } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';
import { maskThumbnail } from '../../engines/mask-engine.js';

// The panel is rebuilt after a run (the mask thumbnail has to change), so the last result is kept
// here — per layer. A message from one layer's run must never greet the next layer the person
// opens; the key is the layer id, so a different layer starts blank.
const lastModelStateByLayer = new Map();

export function maskSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('mask'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const mask = layer.mask;
  const cfg = store.toolSettings.wand;
  const thumb = mask && mask.ops.length ? maskThumbnail(layer) : '';
  const html = `
    <div class="group" id="bg-model-group">
      <h3>${t('bgModelTitle')}</h3>
      <p class="small-note">${t('bgModelNote')}</p>
      <div class="row wrap">
        <button class="btn primary" id="bg-model">${t('bgModelRun')}</button>
      </div>
      <div class="small-note" id="bg-model-state" role="status" aria-live="polite">${lastModelStateByLayer.get(layer.id) ? t(lastModelStateByLayer.get(layer.id)) : ''}</div>
    </div>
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
    // The model is the honest answer to "remove the background": it looks at the picture, not at
    // a colour tolerance. First use downloads ~4.6 MB once and says so while it happens.
    const modelBtn = root.querySelector('#bg-model');
    const modelState = root.querySelector('#bg-model-state');
    modelBtn?.addEventListener('click', async () => {
      if (modelBtn.disabled) return;
      modelBtn.disabled = true;
      const say = (key) => { lastModelStateByLayer.set(layer.id, key); if (modelState) modelState.textContent = t(key); };
      say('bgModelLoading');
      try {
        const res = await store.removeBackgroundWithModel({
          onProgress: ({ status }) => {
            if (status === 'loading') say('bgModelLoading');
            if (status === 'preparing' || status === 'running') say('bgModelRunning');
          }
        });
        if (res.ok) {
          say('bgModelDone');
          store.bus.emit('toast', 'bgModelDone');
        } else {
          say(res.reason === 'unsupported' ? 'bgModelUnsupported' : res.reason === 'noLayer' ? 'bgModelNoImage' : 'bgModelFail');
        }
      } catch (err) {
        say('bgModelFail');
        console.warn('bg model', err);
      } finally {
        modelBtn.disabled = false;
        root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
      }
    });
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
