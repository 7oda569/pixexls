// Document panel: size info, background, import, export, save, new document.
import { t } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';

export function docSheet(store, handlers) {
  const doc = store.doc;
  const html = `
    <div class="group">
      <h3>${t('docInfo')}</h3>
      <div class="row"><span class="lbl">${t('fileName')}</span><span class="grow"></span><span class="mono">${esc(doc.name)}</span></div>
      <div class="row"><span class="lbl">${t('width')} × ${t('height')}</span><span class="grow"></span><span class="mono">${doc.width} × ${doc.height}</span></div>
      <div class="row"><span class="lbl">${t('layersCount')}</span><span class="grow"></span><span class="mono">${doc.layers.length}</span></div>
      <div class="row"><span class="lbl">${t('historySteps')}</span><span class="grow"></span><span class="mono">${store.history.depth}</span></div>
      <div class="row"><span class="lbl">${t('background')}</span><span class="grow"></span>
        <input type="color" id="doc-bg" value="${esc(doc.backgroundColor)}">
        <button class="chip ${doc.background === 'transparent' ? 'on' : ''}" id="doc-bg-toggle">${doc.background === 'transparent' ? t('transparent') : t('solidColor')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${t('importImage')} / ${t('exportPng')}</h3>
      <div class="row wrap">
        <button class="btn" id="doc-import">${t('importImage')}</button>
        <button class="btn" id="doc-export-png">${t('exportPng')}</button>
        <button class="btn" id="doc-export-jpg">${t('exportJpg')}</button>
      </div>
      <div class="row wrap">
        <button class="btn" id="doc-export-psd">${t('exportPsd')}</button>
        <button class="btn" id="doc-export-svg">${t('exportSvg')}</button>
        <button class="btn" id="doc-export-pdf">${t('exportPdf')}</button>
      </div>
      <p class="small-note">${t('exportHint')}</p>
      <div class="row"><span class="lbl">${t('exportJpegQuality')}</span><span class="grow"></span>
        <input type="number" class="num" id="doc-jpg-q" value="92" min="30" max="100">
      </div>
    </div>
    <div class="group">
      <h3>${t('projects')}</h3>
      <div class="row wrap">
        <button class="btn primary" id="doc-save">${t('save')}</button>
        <button class="btn" id="doc-new">${t('newDoc')}</button>
        <button class="btn" id="doc-duplicate">${t('duplicateLayer')}</button>
      </div>
    </div>`;

  function bind(root) {
    const bg = root.querySelector('#doc-bg');
    bg.addEventListener('input', () => {
      store.doc.backgroundColor = bg.value;
      store.doc.background = 'color';
      store.commit('doc-bg', { coalesce: true });
      root.querySelector('#doc-bg-toggle').textContent = t('solidColor');
    });
    root.querySelector('#doc-bg-toggle').addEventListener('click', () => {
      store.doc.background = store.doc.background === 'color' ? 'transparent' : 'color';
      store.commit('doc-bg', { coalesce: false });
      root.querySelector('#doc-bg-toggle').textContent = store.doc.background === 'transparent' ? t('transparent') : t('solidColor');
    });
    root.querySelector('#doc-import').addEventListener('click', () => handlers.importImage());
    root.querySelector('#doc-export-png').addEventListener('click', () => handlers.exportAs('png'));
    root.querySelector('#doc-export-jpg').addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#doc-jpg-q').value) || 92)) / 100;
      handlers.exportAs('jpg', q);
    });
    root.querySelector('#doc-export-psd').addEventListener('click', () => handlers.exportAs('psd'));
    root.querySelector('#doc-export-svg').addEventListener('click', () => handlers.exportAs('svg'));
    root.querySelector('#doc-export-pdf').addEventListener('click', () => handlers.exportAs('pdf'));
    root.querySelector('#doc-save').addEventListener('click', () => handlers.saveNow());
    root.querySelector('#doc-new').addEventListener('click', () => handlers.newDocument());
    root.querySelector('#doc-duplicate').addEventListener('click', () => handlers.duplicateDocument());
  }
  return { title: t('document'), html, bind };
}
