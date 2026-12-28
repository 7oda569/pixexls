// Text panel: edit the active text layer — content, font, size, colour, alignment, direction.
import { t } from '../../core/i18n.js';
import { esc, slider, bindSlider, seg, bindSeg, select, colorField, bindColor } from '../ui-kit.js';
import { ARABIC_FONTS, LATIN_FONTS } from '../../engines/text-engine.js';
import { textAiHtml, bindTextAi } from '../text-ai-block.js';

export function textSheet(store, layerId = null) {
  const layer = store.doc.layers.find((l) => l.id === (layerId || store.doc.activeLayerId));
  if (!layer || layer.type !== 'text') {
    return { title: t('text'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  }
  const fonts = [...ARABIC_FONTS, ...LATIN_FONTS.filter((f) => !ARABIC_FONTS.some((a) => a.family === f.family))];
  const html = `
    ${textAiHtml({ ar: (t('text') === 'نص') })}
    <div class="field"><span class="lbl">${t('text')}</span>
      <textarea id="txt-value" rows="3" maxlength="2000">${esc(layer.text)}</textarea>
    </div>
    <div class="row">
      <div class="field grow"><span class="lbl">${t('font')}</span>
        ${select({ id: 'txt-font', options: fonts.map((f) => ({ value: f.family, label: f.ar || f.family })), value: layer.font })}
      </div>
      ${colorField({ id: 'txt-color', label: t('color'), value: layer.color })}
    </div>
    ${slider({ id: 'txt-size', label: t('fontSize'), value: Math.round(layer.size), min: 6, max: 400, step: 1 })}
    ${slider({ id: 'txt-line', label: t('lineSpacing'), value: layer.lineHeight, min: 0.8, max: 3, step: 0.05 })}
    ${slider({ id: 'txt-track', label: t('letterSpacing'), value: Math.round(layer.letterSpacing || 0), min: -20, max: 100, step: 1 })}
    ${/[\u0600-\u06FF]/.test(layer.text || '') ? `<p class="small-note" id="txt-track-note">${t('letterSpacingArabicNote')}</p>` : ''}
    <div class="row">
      <div class="field grow"><span class="lbl">${t('verticalAlign')}</span>
        ${seg({ id: 'txt-valign', value: layer.verticalAlign || 'middle', options: [{ value: 'top', label: t('top') }, { value: 'middle', label: t('center') }, { value: 'bottom', label: t('bottom') }] })}
      </div>
    </div>
    <div class="row">
      <div class="field grow"><span class="lbl">${t('align')}</span>
        ${seg({ id: 'txt-align', value: layer.align, options: [{ value: 'left', label: t('left') }, { value: 'center', label: t('center') }, { value: 'right', label: t('right') }] })}
      </div>
      <div class="field grow"><span class="lbl">${t('direction')}</span>
        ${seg({ id: 'txt-dir', value: layer.direction, options: [{ value: 'rtl', label: 'RTL' }, { value: 'ltr', label: 'LTR' }] })}
      </div>
    </div>
    <div class="group">
      <h3>${t('inlineStyle')}</h3>
      <p class="small-note">${t('inlineHint')}</p>
      <div class="row wrap">
        <button class="chip" id="run-bold"><b>B</b></button>
        <button class="chip" id="run-italic"><i>I</i></button>
        <input type="color" id="run-color" value="${esc(layer.color)}">
        <input type="number" class="num" id="run-size" value="${Math.round(layer.size)}" min="6" max="400">
        <button class="chip" id="run-apply">${t('applyToSelection')}</button>
        <button class="chip" id="run-clear">${t('clearFormat')}</button>
      </div>
    </div>
    <p class="small-note">${t('phase1')}</p>`;

  function selection(root) {
    const value = root.querySelector('#txt-value');
    return { start: value.selectionStart ?? 0, end: value.selectionEnd ?? 0 };
  }

  function bind(root) {
    const value = root.querySelector('#txt-value');
    const applyRun = (style) => {
      const { start, end } = selection(root);
      if (end <= start) { store.bus.emit('toast', 'selectTextFirst'); return; }
      store.applyTextRun({ start, end, style });
    };
    root.querySelector('#run-bold').addEventListener('click', () => applyRun({ bold: true }));
    root.querySelector('#run-italic').addEventListener('click', () => applyRun({ italic: true }));
    root.querySelector('#run-apply').addEventListener('click', () => {
      applyRun({
        color: root.querySelector('#run-color').value,
        size: Number(root.querySelector('#run-size').value) || layer.size
      });
    });
    root.querySelector('#run-clear').addEventListener('click', () => {
      const { start, end } = selection(root);
      store.clearTextRuns(end > start ? { start, end } : {});
    });
    value.addEventListener('input', () => store.updateLayer(layer.id, { text: value.value }, { label: 'text-value' }));
    const font = root.querySelector('#txt-font');
    font.addEventListener('change', () => store.updateLayer(layer.id, { font: font.value }, { label: 'text-font', coalesce: false }));
    bindColor(root, 'txt-color', (v) => store.updateLayer(layer.id, { color: v }, { label: 'text-color' }));
    bindSlider(root, 'txt-size', (v) => store.updateLayer(layer.id, { size: v }, { label: 'text-size' }));
    bindSlider(root, 'txt-line', (v) => store.updateLayer(layer.id, { lineHeight: v }, { label: 'text-line' }));
    bindSlider(root, 'txt-track', (v) => store.updateLayer(layer.id, { letterSpacing: v }, { label: 'text-track' }));
    bindSeg(root, 'txt-valign', (v) => store.updateLayer(layer.id, { verticalAlign: v }, { label: 'text-valign', coalesce: false }));
    bindSeg(root, 'txt-align', (v) => store.updateLayer(layer.id, { align: v }, { label: 'text-align', coalesce: false }));
    bindSeg(root, 'txt-dir', (v) => store.updateLayer(layer.id, { direction: v }, { label: 'text-dir', coalesce: false }));
    bindTextAi(root, store, { layerId: layer.id, ar: (t('text') === 'نص') });
  }
  return { title: t('text'), html, bind };
}
