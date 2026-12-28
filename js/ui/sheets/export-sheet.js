// Export panel — every format the editor can really write, in one place.
import { t } from '../../core/i18n.js';

function outSize(doc, scale, withBleed) {
  const b = withBleed ? bleedVal(doc) : 0;
  const w = Math.round((doc?.width || 0) * scale) + b * 2 * scale;
  const h = Math.round((doc?.height || 0) * scale) + b * 2 * scale;
  return b > 0 ? `${w}×${h} (+bleed ${b})` : `${w}×${h}`;
}

function bleedVal(doc) {
  const b = doc?.bleed || {};
  return Math.max(0, Math.min(400, Number(b.top) || 0));
}

export function exportSheet(store, handlers) {
  const opts = (handlers.exportOpts && handlers.exportOpts()) || { scale: 1, transparent: false };
  const W = store.doc?.width || 0;
  const H = store.doc?.height || 0;
  const html = `
    <div class="group">
      <h3>${t('exportSize')}</h3>
      <div class="seg" id="ex-scale-row">
        ${[1, 2, 3].map((k) => `<button class="${opts.scale === k ? 'on' : ''}" data-ex-scale="${k}">${k}×</button>`).join('')}
      </div>
      <div class="row"><span class="lbl">${t('exportPixels')}</span><span class="grow"></span>
        <b id="ex-size">${outSize(store.doc, opts.scale, opts.bleed)}</b>
      </div>
      <label class="row" style="gap:8px;align-items:center">
        <input type="checkbox" id="ex-transparent" ${opts.transparent ? 'checked' : ''}>
        <span class="lbl">${t('exportTransparent')}</span>
      </label>
      <p class="small-note">${t('exportTransparentHint')}</p>
      <div class="row" style="gap:8px;margin-top:10px;align-items:center">
        <span class="lbl">هوامش الطباعة (bleed)</span>
        <input type="number" id="ex-bleed-val" min="0" max="400" step="1" value="${bleedVal(store.doc)}" style="width:76px">
        <span class="small-note" style="margin:0">px من كل ناحية</span>
      </div>
      <label class="row" style="gap:6px;margin-top:6px">
        <input type="checkbox" id="ex-bleed" ${opts.bleed && bleedVal(store.doc) > 0 ? 'checked' : ''} ${bleedVal(store.doc) > 0 ? '' : 'disabled'}>
        <span class="lbl" id="ex-bleed-lbl">${bleedVal(store.doc) > 0 ? 'صدّر مع الـbleed' : 'اكتب رقم فوق الأول علشان تشغّله'}</span>
      </label>
      <p class="small-note">المستند بيفضل بمقاسه، والصورة بتكبر بالهوامش دي وبتتعبّى بلون الخلفية — للطباعة اللي بتتقص.</p>
    </div>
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
      <label class="row" style="gap:6px;margin-top:8px">
        <input type="checkbox" id="ex-marks" ${opts.marks ? 'checked' : ''}>
        <span class="lbl">علامات قص في الـPDF (١٠ مم زيادة لو مفيش bleed)</span>
      </label>
      ${(store.pageCount ? store.pageCount() : 1) > 1 ? `<label class="row" style="gap:6px;margin-top:6px">
        <input type="checkbox" id="ex-all-pages" ${opts.allPages ? 'checked' : ''}>
        <span class="lbl">كل الصفحات في PDF واحد (${store.pageCount()} صفحة)</span>
      </label>` : ''}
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
    const state = { scale: opts.scale, transparent: opts.transparent, bleed: !!opts.bleed, marks: !!opts.marks, allPages: !!opts.allPages };
    const push = () => { if (handlers.setExportOpts) handlers.setExportOpts({ ...state }); };
    root.querySelectorAll('[data-ex-scale]').forEach((b) => b.addEventListener('click', () => {
      state.scale = Number(b.dataset.exScale) || 1;
      root.querySelectorAll('[data-ex-scale]').forEach((x) => x.classList.toggle('on', x === b));
      const size = root.querySelector('#ex-size');
      if (size) size.textContent = outSize(store.doc, state.scale, state.bleed);
      push();
    }));
    const bl = root.querySelector('#ex-bleed');
    const sizeEl = () => root.querySelector('#ex-size');
    if (bl) bl.addEventListener('change', () => { state.bleed = bl.checked; if (sizeEl()) sizeEl().textContent = outSize(store.doc, state.scale, state.bleed); if (handlers.setExportOpts) handlers.setExportOpts({ ...state }); });
    const blv = root.querySelector('#ex-bleed-val');
    if (blv) blv.addEventListener('change', () => {
      const v = Math.max(0, Math.min(400, Math.round(Number(blv.value) || 0)));
      blv.value = v;
      store.setBleed({ top: v, right: v, bottom: v, left: v });
      if (bl) { bl.disabled = v === 0; bl.checked = v > 0; state.bleed = v > 0; }
      const lbl = root.querySelector('#ex-bleed-lbl');
      if (lbl) lbl.textContent = v > 0 ? 'صدّر مع الـbleed' : 'اكتب رقم فوق الأول علشان تشغّله';
      if (sizeEl()) sizeEl().textContent = outSize(store.doc, state.scale, state.bleed);
      if (handlers.setExportOpts) handlers.setExportOpts({ ...state });
    });
    const ap = root.querySelector('#ex-all-pages');
    if (ap) ap.addEventListener('change', () => { state.allPages = ap.checked; push(); });
    const mk = root.querySelector('#ex-marks');
    if (mk) mk.addEventListener('change', () => { state.marks = mk.checked; push(); });
    const tr = root.querySelector('#ex-transparent');
    if (tr) tr.addEventListener('change', () => { state.transparent = tr.checked; push(); });
    push();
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
