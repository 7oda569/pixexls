// Filters panel — blur, sharpen, glow, grain, vignette, applied to the active layer.
import { t, getLang } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';
import { LOOKS } from '../../engines/looks.js';

export function filtersSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('filters'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const f = layer.filters || {};
  const html = `
    <div class="group">
      <h3>${t('looks')}</h3>
      <div class="row wrap">
        ${LOOKS.map((look) => `<button class="chip" data-look="${look.id}">${getLang() === 'ar' ? look.ar : look.en}</button>`).join('')}
        <button class="chip" id="look-clear">${t('clearLook')}</button>
      </div>
      <p class="small-note">${t('looksHint')}</p>
    </div>
    <div class="group">
      ${slider({ id: 'fl-blur', label: t('blur'), value: Math.round(f.blur || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-sharpen', label: t('sharpen'), value: Math.round(f.sharpen || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-glow', label: t('glow'), value: Math.round(f.glow || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-noise', label: t('noise'), value: Math.round(f.noise || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-vignette', label: t('vignette'), value: Math.round(f.vignette || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-denoise', label: t('denoise'), value: Math.round(f.denoise || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-clarity', label: t('clarity'), value: Math.round(f.clarity || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-chroma', label: getLang() === 'ar' ? 'انحراف لوني (كروماتيك)' : 'Chromatic aberration', value: Math.round(f.chroma || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-disp', label: getLang() === 'ar' ? 'تشويه موجي (displacement)' : 'Displacement', value: Math.round(f.disp || 0), min: 0, max: 100 })}
    </div>
    <div class="group">
      <h3>${t('motionBlur')}</h3>
      ${slider({ id: 'fl-motion', label: t('motionBlur'), value: Math.round(f.motion || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-motion-angle', label: t('angle'), value: Math.round(f.motionAngle || 0), min: 0, max: 360 })}
    </div>
    <div class="group">
      <h3>${t('gradMap')}</h3>
      ${slider({ id: 'fl-gradmap', label: t('gradMap'), value: Math.round(f.gradMap || 0), min: 0, max: 100 })}
      <div class="row">
        <div class="field"><span class="lbl">${t('shadowColor')}</span><input type="color" id="fl-grad-from" value="${f.gradFrom || '#1b1b3a'}"></div>
        <div class="field"><span class="lbl">${t('highlightColor')}</span><input type="color" id="fl-grad-to" value="${f.gradTo || '#e8b464'}"></div>
      </div>
    </div>
    <button class="btn block" id="fl-reset">${t('resetFilters')}</button>`;
  function bind(root) {
    bindSlider(root, 'fl-blur', (v) => store.setFilters({ blur: v }));
    bindSlider(root, 'fl-sharpen', (v) => store.setFilters({ sharpen: v }));
    bindSlider(root, 'fl-glow', (v) => store.setFilters({ glow: v }));
    bindSlider(root, 'fl-noise', (v) => store.setFilters({ noise: v }));
    bindSlider(root, 'fl-vignette', (v) => store.setFilters({ vignette: v }));
    bindSlider(root, 'fl-denoise', (v) => store.setFilters({ denoise: v }));
    bindSlider(root, 'fl-clarity', (v) => store.setFilters({ clarity: v }));
    bindSlider(root, 'fl-chroma', (v) => store.setFilters({ chroma: v }));
    bindSlider(root, 'fl-disp', (v) => store.setFilters({ disp: v }));
    bindSlider(root, 'fl-motion', (v) => store.setFilters({ motion: v }));
    bindSlider(root, 'fl-motion-angle', (v) => store.setFilters({ motionAngle: v }));
    bindSlider(root, 'fl-gradmap', (v) => store.setFilters({ gradMap: v }));
    const from = root.querySelector('#fl-grad-from');
    const to = root.querySelector('#fl-grad-to');
    from.addEventListener('input', () => store.setFilters({ gradFrom: from.value }));
    to.addEventListener('input', () => store.setFilters({ gradTo: to.value }));
    root.querySelectorAll('[data-look]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.applyLook(btn.dataset.look);
        store.bus.emit('toast', res.ok ? 'lookApplied' : (res.reason || 'noLayer'));
        root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
      });
    });
    const clearLook = root.querySelector('#look-clear');
    if (clearLook) clearLook.addEventListener('click', () => {
      store.clearLook();
      store.bus.emit('toast', 'lookCleared');
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
    root.querySelector('#fl-reset').addEventListener('click', () => {
      store.resetFilters();
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
  }
  return { title: t('filters'), html, bind };
}
