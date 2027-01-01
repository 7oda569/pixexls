// Mask + background-removal panel for the active layer.
import { t } from '../../core/i18n.js';
import { describeControl } from '../../engines/retouch-units.js';
import { slider, bindSlider, bindDesc } from '../ui-kit.js';
import { maskThumbnail } from '../../engines/mask-engine.js';

// The panel is rebuilt after a run (the mask thumbnail has to change), so the last result is kept
// here — per layer. A message from one layer's run must never greet the next layer the person
// opens; the key is the layer id, so a different layer starts blank.
const lastModelStateByLayer = new Map();
// The same idea for the on-device model buttons: a result belongs to the layer it was run on.
const lastAiStateByLayer = new Map();

export function maskSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('mask'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const mask = layer.mask;
  const cfg = store.toolSettings.wand;
  const thumb = mask && mask.ops.length ? maskThumbnail(layer) : '';
  const html = `
    <div class="group" id="ai-models-group">
      <h3>${t('aiModelsTitle')}</h3>
      <p class="small-note">${t('aiModelsNote')}</p>
      <div class="row wrap">
        <button class="btn primary" id="ai-matte">${t('aiMatteRun')}</button>
        <span class="small-note">٦٫٦MB</span>
      </div>
      <p class="small-note">${t('aiMatteNote')}</p>
      <div class="row wrap">
        <button class="chip" id="ai-upscale">${t('aiUpscaleRun')}</button>
        <span class="small-note">٧٫١MB</span>
      </div>
      <p class="small-note">${t('aiUpscaleNote')}</p>
      <div class="row wrap">
        <button class="chip" id="ai-depth">${t('aiDepthRun')}</button>
        <span class="small-note">٢٧٫٣MB</span>
      </div>
      <p class="small-note">${t('aiDepthNote')}</p>
      <div class="small-note" id="ai-state" role="status" aria-live="polite">${lastAiStateByLayer.get(layer.id) || ''}</div>
    </div>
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
      ${slider({ desc: '', id: 'bg-tol', label: t('tolerance'), value: cfg.tolerance, min: 4, max: 120 })}
      ${slider({ desc: '', id: 'bg-feather', label: t('feather'), value: cfg.feather, min: 0, max: 12 })}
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
    for (const id of ['bg-tol','bg-feather']) {
      bindDesc(root, id, (v) => { const d = describeControl(id, v); return d ? { text: d.text, formula: d.formula } : ''; });
    }
    // The on-device models: imported on the first press, downloaded once, and every step reports the
    // real megabytes it has taken so far. The size is printed next to each button before it is pressed.
    const aiState = root.querySelector('#ai-state');
    const sayAi = (text) => { lastAiStateByLayer.set(layer.id, text); if (aiState) aiState.textContent = text; };
    const megabytes = (loaded, total) => `${(loaded / 1048576).toFixed(1)}/${(total / 1048576).toFixed(1)}`;
    const runAi = async (btn, call) => {
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      sayAi(t('aiWorking'));
      try {
        const res = await call({
          onProgress: ({ status, loaded, total }) => {
            if (status === 'download' && total) sayAi(t('aiFirstDownload').replace('{done}', megabytes(loaded, total).split('/')[0]).replace('{total}', megabytes(loaded, total).split('/')[1]));
            else if (status === 'compile' || status === 'running') sayAi(t('aiWorking'));
          }
        });
        if (res.ok) {
          const done = t('aiDoneMs').replace('{ms}', String(res.ms || 0));
          sayAi(done);
          store.bus.emit('toast', 'aiDone');
        } else if (res.reason === 'tooLarge') sayAi(t('aiTooLarge').replace('{max}', String(res.max || 1024)));
        else if (res.reason === 'noPixels' || res.reason === 'noLayer') sayAi(t('aiNeedsPixels'));
        else sayAi(t('aiFailed'));
      } catch (err) {
        sayAi(t('aiFailed'));
        console.warn('ai model', err);
      } finally {
        btn.disabled = false;
        root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
      }
    };
    const aiMatteBtn = root.querySelector('#ai-matte');
    aiMatteBtn?.addEventListener('click', () => runAi(aiMatteBtn, (o) => store.matteWithAiModel(o)));
    const aiUpBtn = root.querySelector('#ai-upscale');
    aiUpBtn?.addEventListener('click', () => runAi(aiUpBtn, (o) => store.upscaleWithAiModel(o)));
    const aiDepthBtn = root.querySelector('#ai-depth');
    aiDepthBtn?.addEventListener('click', () => runAi(aiDepthBtn, (o) => store.depthWithAiModel(o)));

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
