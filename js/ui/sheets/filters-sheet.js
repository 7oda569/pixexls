// Filters panel — blur, sharpen, glow, grain, vignette, applied to the active layer.
import { t } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';

export function filtersSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('filters'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const f = layer.filters || {};
  const html = `
    <div class="group">
      ${slider({ id: 'fl-blur', label: t('blur'), value: Math.round(f.blur || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-sharpen', label: t('sharpen'), value: Math.round(f.sharpen || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-glow', label: t('glow'), value: Math.round(f.glow || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-noise', label: t('noise'), value: Math.round(f.noise || 0), min: 0, max: 100 })}
      ${slider({ id: 'fl-vignette', label: t('vignette'), value: Math.round(f.vignette || 0), min: 0, max: 100 })}
    </div>
    <button class="btn block" id="fl-reset">${t('resetFilters')}</button>`;
  function bind(root) {
    bindSlider(root, 'fl-blur', (v) => store.setFilters({ blur: v }));
    bindSlider(root, 'fl-sharpen', (v) => store.setFilters({ sharpen: v }));
    bindSlider(root, 'fl-glow', (v) => store.setFilters({ glow: v }));
    bindSlider(root, 'fl-noise', (v) => store.setFilters({ noise: v }));
    bindSlider(root, 'fl-vignette', (v) => store.setFilters({ vignette: v }));
    root.querySelector('#fl-reset').addEventListener('click', () => {
      store.resetFilters();
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
  }
  return { title: t('filters'), html, bind };
}
