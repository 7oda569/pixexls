// Text panel: edit the active text layer — content, font, size, colour, alignment, direction.
import { t } from '../../core/i18n.js';
import { esc, slider, bindSlider, seg, bindSeg, select, colorField, bindColor } from '../ui-kit.js';
import { readStyles, saveStyle, removeStyle, stylePatch } from '../../engines/text-styles.js';

// Survives the re-render that follows every action in this panel.
let txtStyleNote = '';
let txtFitNote = '';
import { ARABIC_FONTS, LATIN_FONTS } from '../../engines/text-engine.js';
import { textAiHtml, bindTextAi } from '../text-ai-block.js';
import { isArabic, canvasMeasurer, justifyBlock, probeMissing, glyphLabel, toArabicDigits, toWesternDigits, isolateLtrRuns } from '../../engines/arabic-type.js';

export function textSheet(store, layerId = null) {
  const layer = store.doc.layers.find((l) => l.id === (layerId || store.doc.activeLayerId));
  if (!layer || layer.type !== 'text') {
  return { title: t('text'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  }
  const fonts = [...ARABIC_FONTS, ...LATIN_FONTS.filter((f) => !ARABIC_FONTS.some((a) => a.family === f.family))];
  const styles = readStyles();
  // Re-render this panel after the list changes: the sheet has no refresh handler of its own.
  const rerenderSelf = () => {
    if (typeof window !== 'undefined' && window.__pixexls?.ui) window.__pixexls.ui.openSheet('text', { layerId: layer.id });
  };
  const bindTextStyles = (root) => {
  root.querySelector('#txt-style-save')?.addEventListener('click', () => {
    const nameEl = root.querySelector('#txt-style-name');
    const note = root.querySelector('#txt-style-note');
    const res = saveStyle(nameEl?.value, layer);
    if (!res.ok) {
      if (note) note.textContent = res.reason === 'noName' ? 'اكتب اسم للستايل الأول' : 'الطبقة مفيهاش خصائص نص';
      return;
    }
    store.bus.emit('toast', `اتحفظ الستايل: ${res.name}`);
    txtStyleNote = `اتحفظ «${res.name}»`;
    rerenderSelf();
  });
  root.querySelectorAll('[data-style-apply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = readStyles().find((x) => x.id === btn.dataset.styleApply);
      if (!st) return;
      const patch = stylePatch(st.style);
      // Every selected text layer takes the style; the rest of the selection is left alone.
      const ids = store.selectionIds();
      const res = store.applyTextStyleTo(ids.length ? ids : [layer.id], patch);
      txtStyleNote = res.ok
        ? `اتطبّق «${st.name}» على ${res.count} ${res.count === 1 ? 'طبقة نص' : 'طبقات نص'}`
        : 'مفيش طبقة نص محددة';
      rerenderSelf();
    });
  });
  root.querySelectorAll('[data-style-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      removeStyle(btn.dataset.styleDel);
      rerenderSelf();
    });
  });
  };

  const html = `
    <div class="field"><span class="lbl">${t('text')}</span>
      <textarea id="txt-value" rows="3" maxlength="2000">${esc(layer.text)}</textarea>
    </div>
    <p class="small-note" id="txt-missing" hidden style="color:#f59e0b;margin:0 0 8px"></p>
    <div class="row">
      <div class="field grow"><span class="lbl">${t('font')}</span>
        ${select({ id: 'txt-font', options: fonts.map((f) => ({ value: f.family, label: f.ar || f.family })), value: layer.font })}
      </div>
      ${colorField({ id: 'txt-color', label: t('color'), value: layer.color })}
    </div>
    ${slider({ id: 'txt-size', label: t('fontSize'), value: Math.round(layer.size), min: 6, max: 400, step: 1 })}
    <div class="row wrap" style="gap:6px">
      <button class="btn" id="txt-fit" title="يختار أكبر مقاس يخلي النص جوه الصندوق">املأ الصندوق بالنص</button>
      <span class="small-note" id="txt-fit-note">${txtFitNote}</span>
    </div>
    ${textAiHtml({ ar: (t('text') === 'نص') })}
    <div class="group" id="ar-type">
      <h3>${t('text') === 'نص' ? 'التايبوجرافي العربي' : 'Arabic typography'}</h3>
      <p class="small-note" id="ar-note"></p>
      <div class="row wrap" style="gap:6px">
        <button class="btn" id="ar-justify">${t('text') === 'نص' ? 'ساوِ السطور بالكشيدة' : 'Justify with kashida'}</button>
        <button class="btn" id="ar-check">${t('text') === 'نص' ? 'افحص تغطية الخط' : 'Check font coverage'}</button>
        <button class="btn" id="ar-digits">${t('text') === 'نص' ? 'حوّل الأرقام لعربي-هندي' : 'Arabic-Indic digits'}</button>
        <button class="btn" id="ar-isolate">${t('text') === 'نص' ? 'اعزل النص اللاتيني' : 'Isolate Latin runs'}</button>
      </div>
      <div id="ar-out" class="small-note" style="white-space:pre-wrap"></div>
    </div>
    <div class="group" id="tp-block">
      <h3>${t('text') === 'نص' ? 'نص على مسار' : 'Text on a path'}</h3>
      <p class="small-note" id="tp-note"></p>
      <div class="row wrap" style="gap:6px">
        <button class="btn" id="tp-bind">${t('text') === 'نص' ? 'حط النص على المسار' : 'Put the text on the path'}</button>
        <button class="btn" id="tp-clear">${t('text') === 'نص' ? 'شيل المسار' : 'Take it off the path'}</button>
      </div>
    </div>
    </div>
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
    <div class="group" id="txt-styles">
      <h3>ستايلات النص</h3>
      <p class="small-note">احفظ شكل النص (خط/مقاس/لون/محاذاة/تباعد/اتجاه) وطبّقه على أي طبقة نص تانية — المحتوى والمكان مش جزء من الستايل.</p>
      <div class="row wrap" style="gap:6px">
        <input class="text" id="txt-style-name" placeholder="اسم الستايل (مثال: عنوان رئيسي)" style="flex:1;min-width:150px" maxlength="40" />
        <button class="btn primary" id="txt-style-save">احفظ الستايل</button>
      </div>
      <div class="row wrap" id="txt-style-list" style="gap:4px;margin-top:6px">
        ${styles.length
          ? styles.map((st) => `<span class="row" style="gap:2px;align-items:center">
              <button class="chip" data-style-apply="${st.id}" title="طبّق ${esc(st.name)}">${esc(st.name)}</button>
              <button class="chip" data-style-del="${st.id}" title="احذف">✕</button>
            </span>`).join('')
          : '<span class="small-note">مفيش ستايلات محفوظة لسه.</span>'}
      </div>
      <p class="small-note" id="txt-style-note">${txtStyleNote}</p>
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
    bindTextStyles(root);
    root.querySelector('#txt-fit')?.addEventListener('click', () => {
      const res = store.fitTextToBox(layer.id);
      txtFitNote = res.ok
        ? `اتظبط: ${res.from} → ${res.to}px`
        : res.reason === 'alreadyFits' ? `النص مالي الصندوق خلاص (${res.size}px)` : 'مقدرتش أظبط النص';
      rerenderSelf();
    });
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
    value.addEventListener('input', () => { store.updateLayer(layer.id, { text: value.value }, { label: 'text-value' }); checkCoverage(); });
    const font = root.querySelector('#txt-font');
    font.addEventListener('change', () => { store.updateLayer(layer.id, { font: font.value }, { label: 'text-font', coalesce: false }); checkCoverage(); });
    bindColor(root, 'txt-color', (v) => store.updateLayer(layer.id, { color: v }, { label: 'text-color' }));
    bindSlider(root, 'txt-size', (v) => store.updateLayer(layer.id, { size: v }, { label: 'text-size' }));
    bindSlider(root, 'txt-line', (v) => store.updateLayer(layer.id, { lineHeight: v }, { label: 'text-line' }));
    bindSlider(root, 'txt-track', (v) => store.updateLayer(layer.id, { letterSpacing: v }, { label: 'text-track' }));
    bindSeg(root, 'txt-valign', (v) => store.updateLayer(layer.id, { verticalAlign: v }, { label: 'text-valign', coalesce: false }));
    bindSeg(root, 'txt-align', (v) => store.updateLayer(layer.id, { align: v }, { label: 'text-align', coalesce: false }));
    bindSeg(root, 'txt-dir', (v) => store.updateLayer(layer.id, { direction: v }, { label: 'text-dir', coalesce: false }));
    bindTextAi(root, store, { layerId: layer.id, ar: (t('text') === 'نص') });

    // ---- text on a path ----
    const tpNote = root.querySelector('#tp-note');
    const paths = (store.doc.layers || []).filter((l) => l.type === 'path' && (l.nodes || []).length > 1);
    const paintPath = () => {
      if (!tpNote) return;
      const bound = ((store.doc.layers || []).find((l) => l.id === layer.id) || {}).textPath;
      tpNote.textContent = bound
        ? (t('text') === 'نص' ? `النص ماشي على مسار (${bound.nodes.length} نقطة).` : `The text follows a path (${bound.nodes.length} nodes).`)
        : paths.length
          ? (t('text') === 'نص' ? `فيه ${paths.length} مسار في التصميم — اختار واحد.` : `${paths.length} path(s) in the design — pick one.`)
          : (t('text') === 'نص' ? 'مفيش مسار في التصميم — ارسم واحد بأداة القلم الأول.' : 'No path in the design — draw one with the pen first.');
    };
    paintPath();
    root.querySelector('#tp-bind')?.addEventListener('click', () => {
      if (!paths.length) { if (tpNote) tpNote.textContent = t('text') === 'نص' ? 'مفيش مسار تربطه.' : 'No path to bind.'; return; }
      const out = store.bindTextToPath(layer.id, paths[0].id);
      paintPath();
      if (tpNote && !out.ok) tpNote.textContent = t('text') === 'نص' ? 'مقدرتش أربط النص بالمسار.' : 'Could not bind the text.';
    });
    root.querySelector('#tp-clear')?.addEventListener('click', () => { store.clearTextPath(layer.id); paintPath(); });

    // ---- Arabic typography ----
    const arNote = root.querySelector('#ar-note');
    const arOut = root.querySelector('#ar-out');

    // Font coverage, checked by itself instead of behind a button: a character the font does not have
    // draws a box in the design and in the export, and the user should see that the moment they type it.
    const missingLine = root.querySelector('#txt-missing');
    const checkCoverage = () => {
      if (!missingLine) return [];
      let missing = [];
      try {
        const measure = canvasMeasurer(layer.font || 'Cairo', Math.round(layer.size || 48));
        missing = probeMissing(layer.text || '', measure.drawGlyph);
      } catch { missing = []; }
      missingLine.hidden = missing.length === 0;
      missingLine.textContent = missing.length
        ? `${t('text') === 'نص' ? 'الخط ناقصه حروف:' : 'Missing from this font:'} ${missing.map((c) => `"${glyphLabel(c)}"`).join(' ')} ${t('text') === 'نص' ? '— هيتحوّل لمربع في التصميم وفي التصدير. غيّر الخط أو شيل الحرف.' : '— it draws as a box in the design and in the export. Change the font or remove the character.'}`
        : '';
      return missing;
    };
    setTimeout(checkCoverage, 30);
    store.bus.on?.('doc:changed', checkCoverage);
    // Always read the layer as it is now: the panel can outlive several edits.
    const currentText = () => String(((store.doc.layers || []).find((l) => l.id === layer.id) || layer).text || '');
    const arText = currentText();
    const arabic = isArabic(arText);
    if (arNote) {
      arNote.textContent = arabic
        ? (t('text') === 'نص'
          ? 'الطبقة عربي: تباعد الحروف بيتقفل تلقائيًا لأنه بيقطّع الوصل. التساوي بيستخدم كشيدة (ـ) مش تمديد مسافات.'
          : 'This layer is Arabic: letter spacing is forced to 0 because it cuts the joins. Justification uses kashida, not stretched gaps.')
        : (t('text') === 'نص' ? 'الطبقة مش عربي — الأدوات دي بتشتغل برضه لو حبيت.' : 'This layer is not Arabic — the tools still work if you want them.');
    }
    const trackInput = root.querySelector('#txt-track');
    if (arabic && trackInput) { trackInput.disabled = true; trackInput.value = 0; }
    const stageText = (next, label) => {
      const staged = store.stageSuggestion({
        id: 'ar-type', kind: 'text', title: label,
        why: t('text') === 'نص' ? 'بيغيّر نص الطبقة — خطوة واحدة وقابلة للـUndo.' : 'Changes the layer text — one step, undoable.',
        confidence: 0.7,
        changes: [{ layerId: layer.id, before: { text: layer.text }, after: { text: next } }]
      });
      if (!staged.ok) return false;
      // Shown in the review panel with the before/after text; applied only when the person agrees.
      store.bus.emit('sheet:open', 'review');
      return true;
    };
    root.querySelector('#ar-justify')?.addEventListener('click', () => {
      const measure = canvasMeasurer(layer.font || 'Cairo', Math.round(layer.size || 48));
      const lines = justifyBlock(currentText(), Math.max(40, Math.round(layer.w || 400)), measure);
      const next = lines.map((l) => l.text).join('\n');
      const ok = stageText(next, t('text') === 'نص' ? 'تساوي بالكشيدة' : 'Kashida justification');
      if (arOut) arOut.textContent = ok
        ? `${lines.filter((l) => l.added > 0).length} ${t('text') === 'نص' ? 'سطر اتساوى بـ' : 'lines justified with'} ${lines.reduce((s2, l) => s2 + l.added, 0)} ${t('text') === 'نص' ? 'كشيدة' : 'kashidas'}`
        : (t('text') === 'نص' ? 'مفيش مواضع كشيدة في النص ده.' : 'No kashida positions in this text.');
    });
    root.querySelector('#ar-check')?.addEventListener('click', () => {
      const measure = canvasMeasurer(layer.font || 'Cairo', Math.round(layer.size || 48));
      const missing = probeMissing(currentText(), measure.drawGlyph);
      if (arOut) arOut.textContent = missing.length
        ? `${t('text') === 'نص' ? 'الخط ناقصه' : 'Missing from the font'}: ${missing.join(' ')}`
        : (t('text') === 'نص' ? 'الخط فيه كل الحروف اللي في النص.' : 'The font covers every character in the text.');
    });
    root.querySelector('#ar-digits')?.addEventListener('click', () => {
      const now = currentText();
      const next = toArabicDigits(now);
      const ok = next !== now && stageText(next, t('text') === 'نص' ? 'أرقام عربي-هندي' : 'Arabic-Indic digits');
      if (arOut) arOut.textContent = ok ? toWesternDigits(next) + ' → ' + next : (t('text') === 'نص' ? 'مفيش أرقام غربية في النص.' : 'No western digits in the text.');
    });
    root.querySelector('#ar-isolate')?.addEventListener('click', () => {
      const now = currentText();
      const next = isolateLtrRuns(now);
      const ok = next !== now && stageText(next, t('text') === 'نص' ? 'عزل النص اللاتيني' : 'Isolate Latin runs');
      if (arOut) arOut.textContent = ok ? (t('text') === 'نص' ? 'اتعزلت المقاطع اللاتينية بعلامات عزل bidi.' : 'Latin runs wrapped in bidi isolates.') : (t('text') === 'نص' ? 'مفيش مقاطع لاتينية.' : 'No Latin runs.');
    });
  }
    return { title: t('text'), html, bind };
}
