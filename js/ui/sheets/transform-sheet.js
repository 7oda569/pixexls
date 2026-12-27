// Transform panel: position, scale, rotation — numeric controls that work with a thumb.
import { t } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';

export function transformSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('transform'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const html = `
    ${slider({ id: 'tr-x', label: t('posX'), value: Math.round(layer.x), min: -2000, max: 6000, step: 1 })}
    ${slider({ id: 'tr-y', label: t('posY'), value: Math.round(layer.y), min: -2000, max: 6000, step: 1 })}
    ${slider({ id: 'tr-scale', label: t('scale'), value: Math.round((layer.scaleX || 1) * 100), min: 5, max: 400, step: 1 })}
    ${slider({ id: 'tr-rot', label: t('rotation'), value: Math.round(layer.rotation || 0), min: -180, max: 180, step: 1 })}
    <div class="row wrap">
      <button class="btn" id="tr-reset">${t('resetTransform')}</button>
      <button class="btn" id="tr-center">${t('center')}</button>
    </div>
    <p class="small-note">${t('tipPinch')} · ${t('tipPan')}</p>`;
  function bind(root) {
    bindSlider(root, 'tr-x', (v) => store.updateLayer(layer.id, { x: v }, { label: 'tr-x' }));
    bindSlider(root, 'tr-y', (v) => store.updateLayer(layer.id, { y: v }, { label: 'tr-y' }));
    bindSlider(root, 'tr-scale', (v) => store.updateLayer(layer.id, { scaleX: v / 100, scaleY: v / 100 }, { label: 'tr-scale' }));
    bindSlider(root, 'tr-rot', (v) => store.updateLayer(layer.id, { rotation: v }, { label: 'tr-rot' }));
    root.querySelector('#tr-reset').addEventListener('click', () => {
      store.updateLayer(layer.id, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, { label: 'tr-reset', coalesce: false });
    });
    root.querySelector('#tr-center').addEventListener('click', () => {
      const x = Math.round((store.doc.width - layer.w * (layer.scaleX || 1)) / 2);
      const y = Math.round((store.doc.height - layer.h * (layer.scaleY || 1)) / 2);
      store.updateLayer(layer.id, { x, y }, { label: 'tr-center', coalesce: false });
    });
  }
  return { title: t('transform'), html, bind };
}
