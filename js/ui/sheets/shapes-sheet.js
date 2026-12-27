// Shape library panel — insert an editable vector shape into the document.
import { t } from '../../core/i18n.js';
import { SHAPE_PRESETS } from '../../engines/shapes-library.js';
import { getLang } from '../../core/i18n.js';

export function shapesSheet(store) {
  const html = `
    <div class="group">
      <h3>${t('shapeLibrary')}</h3>
      <div class="preset-grid">
        ${SHAPE_PRESETS.map((p) => `<button class="preset" data-shape="${p.id}">${getLang() === 'ar' ? p.ar : p.en}<small>${p.nodes.length} ${t('points')}</small></button>`).join('')}
      </div>
      <p class="small-note">${t('shapeLibraryHint')}</p>
    </div>`;
  function bind(root) {
    root.querySelectorAll('[data-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = SHAPE_PRESETS.find((p) => p.id === btn.dataset.shape);
        if (!preset) return;
        store.insertShapePreset(preset, { size: 0.5 });
        store.bus.emit('toast', 'shapeInserted');
      });
    });
  }
  return { title: t('shapeLibrary'), html, bind };
}
