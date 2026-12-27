// Templates panel — start from a ready layout built from real, editable layers.
import { t, getLang } from '../../core/i18n.js';
import { TEMPLATES } from '../../engines/templates.js';

export function templatesSheet(store, handlers = {}) {
  const html = `
    <div class="group">
      <h3>${t('templates')}</h3>
      <div class="preset-grid">
        ${TEMPLATES.map((tpl) => `<button class="preset" data-tpl="${tpl.id}">${getLang() === 'ar' ? tpl.ar : tpl.en}<small>${tpl.w} × ${tpl.h}</small></button>`).join('')}
      </div>
      <p class="small-note">${t('templatesHint')}</p>
    </div>`;
  function bind(root) {
    root.querySelectorAll('[data-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = TEMPLATES.find((x) => x.id === btn.dataset.tpl);
        if (!tpl) return;
        store.applyTemplate(tpl);
        store.bus.emit('toast', 'templateLoaded');
        store.bus.emit('doc:loaded', store.doc);
        handlers.onLoad?.();
      });
    });
  }
  return { title: t('templates'), html, bind };
}
