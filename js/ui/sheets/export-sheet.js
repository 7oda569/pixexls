// Export panel — every format the editor can really write, in one place.
import { t } from '../../core/i18n.js';

export function exportSheet(store, handlers) {
  const html = `
    <div class="group">
      <h3>${t('exportPng')} · ${t('exportJpg')}</h3>
      <div class="row wrap">
        <button class="btn primary" id="ex-png">${t('exportPng')}</button>
        <button class="btn" id="ex-jpg">${t('exportJpg')}</button>
      </div>
      <div class="row"><span class="lbl">${t('exportJpegQuality')}</span><span class="grow"></span>
        <input type="number" class="num" id="ex-jpg-q" value="92" min="30" max="100">
      </div>
    </div>
    <div class="group">
      <h3>${t('exportPsd')} · ${t('exportSvg')} · ${t('exportPdf')}</h3>
      <div class="row wrap">
        <button class="btn" id="ex-psd">${t('exportPsd')}</button>
        <button class="btn" id="ex-svg">${t('exportSvg')}</button>
        <button class="btn" id="ex-pdf">${t('exportPdf')}</button>
      </div>
      <p class="small-note">${t('exportHint')}</p>
    </div>
    <div class="group">
      <h3>${t('saveProjectFile')}</h3>
      <div class="row wrap">
        <button class="btn" id="ex-project">${t('saveProjectFile')}</button>
      </div>
      <p class="small-note">${t('projectFileHint')}</p>
    </div>`;

  function bind(root) {
    root.querySelector('#ex-png').addEventListener('click', () => handlers.exportAs('png'));
    root.querySelector('#ex-jpg').addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#ex-jpg-q').value) || 92)) / 100;
      handlers.exportAs('jpg', q);
    });
    root.querySelector('#ex-psd').addEventListener('click', () => handlers.exportAs('psd'));
    root.querySelector('#ex-svg').addEventListener('click', () => handlers.exportAs('svg'));
    root.querySelector('#ex-pdf').addEventListener('click', () => handlers.exportAs('pdf'));
    root.querySelector('#ex-project').addEventListener('click', () => {
      const res = store.saveProjectFile();
      store.bus.emit('toast', res.ok ? 'projectFileSaved' : (res.reason || 'noDoc'));
    });
  }
  return { title: t('export'), html, bind };
}
