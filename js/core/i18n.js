// Arabic/English dictionary + dir handling (requirement 26/144/371).
export const dict = {
  ar: {
    appName: 'Pixexls', menu: 'القائمة', undo: 'تراجع', redo: 'إعادة', close: 'إغلاق',
    saved: 'محفوظ', saving: 'بيتحفظ…', saveError: 'الحفظ فشل', savedHint: 'حالة الحفظ',
    tools: 'الأدوات', move: 'تحريك', brush: 'فرشاة', eraser: 'ممحاة', selectRect: 'تحديد مستطيل',
    lasso: 'تحديد حر', text: 'نص', shape: 'أشكال', eyedropper: 'قطارة', hand: 'تحريك العرض',
    size: 'الحجم', hardness: 'الصلابة', opacity: 'الشفافية', color: 'اللون', fill: 'الملء',
    stroke: 'الحدود', strokeWidth: 'سُمك الحدود', font: 'الخط', fontSize: 'حجم الخط',
    align: 'المحاذاة', direction: 'اتجاه النص', left: 'يسار', center: 'وسط', right: 'يمين',
    rtl: 'عربي (RTL)', ltr: 'إنجليزي (LTR)', rect: 'مستطيل', ellipse: 'دايرة', line: 'خط',
    layers: 'الطبقات', addLayer: 'إضافة طبقة', deleteLayer: 'حذف', duplicateLayer: 'نسخ', copyLayerToPages: 'نسخ للصفحات', pasteLayers: 'لصق طبقة منسوخة', pasteLayersHint: 'الطبقة المنسوخة بتتلصق في أي صفحة أو مشروع، وبتاخد اسم جديد ومكان مزحلق ٢٤ بكسل', layersCopied: 'الطبقة اتنسخت — افتح أي صفحة والصقها', layersPasted: 'الطبقة اتلصقت في الصفحة دي', layersPastedOnPage: 'الطبقة اتلصقت في الصفحة اللي اخترتها', pageDuplicated: 'الصفحة اتنسخت بطبقاتها ومجموعاتها', copyImage: 'انسخ الصورة', copyImageHint: 'يحط التصميم في الحافظة كصورة PNG جاهزة للصق في أي مكان', imageCopied: 'الصورة اتنسخت — الصقها في أي مكان', copyImageUnsupported: 'المتصفح ده مش بيسمح بالنسخ للحافظة — استخدم تصدير PNG', marginPx: 'هامش (بكسل)', cropToArtwork: 'اقصص على الرسم', cropToArtworkHint: 'يخلي مقاس المستند على قد الرسم كله (بهامش لو حبيت) بدل المساحة الفاضية', croppedToArtwork: 'المستند اتقصّ على الرسم', noArtwork: 'مفيش رسم ظاهر يتقصّ عليه', expandCanvas: 'وسّع الكانفس', expandHint: 'يزوّد هامش حوالين التصميم من كل ناحية والطبقات بتفضل في مكانها', canvasExpanded: 'الكانفس اتوسّع بالهامش', noMargin: 'اكتب هامش أكبر من صفر', cropToSelection: 'اقصص المستند على التحديد', cropToSelectionHint: 'يخلي مقاس المستند على قد التحديد بالظبط، والطبقات بتفضل في مكانها', croppedToSelection: 'المستند اتقصّ على التحديد', cropNeedsSelection: 'اعمل تحديد مستطيل الأول (أداة التحديد)', flipLayerH: 'اقلب أفقي', flipLayerV: 'اقلب رأسي', layerFlipped: 'الطبقة اتقلبت', bringToFront: 'قدّم للكل', sendToBack: 'ابعت للآخر', movedToFront: 'الطبقة بقت فوق الكل', movedToBack: 'الطبقة بقت تحت الكل', lockAll: 'اقفل الكل', unlockAll: 'شيل القفل', hideAll: 'اخفي الكل', showAll: 'اظهر الكل', allLocked: 'كل الطبقات اتقفلت', allUnlocked: 'القفل اتشال من كل الطبقات', allHidden: 'كل الطبقات اتخفت', allShown: 'كل الطبقات ظهرت', nothingChanged: 'مفيش حاجة اتغيّرت — كله كان كده', coverCanvas: 'غطّي الكانفس', containCanvas: 'احتوي الكانفس', coverHint: 'يكبّر الطبقة لحد ما تملأ المستند كله (الأطراف تخرج بره)', containHint: 'يصغّر الطبقة لحد ما تدخل جوّا المستند كله من غير ما يتقص منها حاجة', fittedCover: 'الطبقة بقت مالية المستند', fittedContain: 'الطبقة بقت جوّا المستند بالكامل', trimToContent: 'اقصص على الرسم', trimHint: 'يشيل الهامش الفاضي حوالين الرسم ويخلي الطبقة على قد الرسم بالظبط', trimmed: 'الطبقة اتقصّت على الرسم', trimNothing: 'مفيش هامش يتشال — الطبقة على قد الرسم', rasterOnly: 'البند ده للطبقات النقطية بس', rasterize: 'حوّل لصورة', rasterizeHint: 'يحوّل النص أو الشكل لبكسلات زي ما هو ظاهر بالظبط — المكان والمقاس والتأثيرات بتفضل، والنص ما يبقاش قابل للتعديل', rasterized: 'الطبقة بقت صورة', alreadyRaster: 'الطبقة صورة أصلاً', copyStyle: 'انسخ الستايل', pasteStyle: 'الصق الستايل', copyStyleHint: 'ينسخ التأثيرات والبلند والشفافية والفلاتر والتعديلات — من غير المحتوى ولا المكان', pasteStyleHint: 'بيلصق الستايل على الطبقة (أو الطبقات المختارة) من غير ما يلمس النص أو المكان', styleCopied: 'ستايل الطبقة اتنسخ', stylePasted: 'الستايل اتلصق على الطبقة', pasteInto: 'الصق في', pastePageHint: 'اختار صفحة والطبقة المنسوخة هتلصق فيها من غير ما تسيب الصفحة الحالية',
    adjustments: 'تعديلات الألوان', transform: 'تحجيم وتحريك', document: 'المستند',
    projects: 'المشاريع', about: 'عن البرنامج', status: 'حالة الميزات', plugins: 'الإضافات', promptBuilder: 'باني البرومبت', scene3d: '3D', aiAssistant: 'مساعد AI', settingsIO: 'نقل الإعدادات', assistantChat: 'المساعد',
    brightness: 'السطوع', contrast: 'التباين', saturation: 'التشبع', hue: 'درجة اللون (Hue)',
    levels: 'Levels', curves: 'Curves', reset: 'تصفير', apply: 'تطبيق',
    blackPoint: 'أسود', whitePoint: 'أبيض', gamma: 'جاما', outputBlack: 'إخراج أسود', outputWhite: 'إخراج أبيض',
    newDoc: 'مستند جديد', width: 'العرض', height: 'الارتفاع', background: 'الخلفية',
    transparent: 'شفافة', solidColor: 'لون', preset: 'مقاس جاهز', custom: 'مقاس مخصص',
    create: 'إنشاء', cancel: 'إلغاء', save: 'حفظ', open: 'فتح', delete: 'حذف', rename: 'إعادة تسمية',
    exportPng: 'تصدير PNG', exportJpg: 'تصدير JPG', importImage: 'استيراد صورة',
    zoomIn: 'تكبير', zoomOut: 'تصغير', zoomFit: 'ملاءمة', selectAll: 'تحديد الكل',
    deselect: 'إلغاء التحديد', toolOptions: 'خيارات الأداة', locked: 'مقفول', visible: 'ظاهر',
    blendMode: 'بلند مود', normal: 'عادي', multiply: 'ضرب', screen: 'شاشة', overlay: 'تراكب',
    darken: 'تغميق', lighten: 'تفتيح', colorDodge: 'تفتيح لوني', colorBurn: 'حرق لوني',
    hardLight: 'ضوء قوي', softLight: 'ضوء ناعم', difference: 'فرق', exclusion: 'استبعاد',
    hueBlend: 'تدرّج اللون', saturationBlend: 'التشبّع', colorBlend: 'اللون', luminosityBlend: 'الإضاءة',
    noLayer: 'مفيش طبقة محددة', lockedLayer: 'الطبقة مقفولة', projectSaved: 'المشروع اتحفظ',
    projectLoaded: 'المشروع اتفتح', exported: 'تم التصدير', imported: 'الصورة اتضافت',
    undoDone: 'تم التراجع', redoDone: 'تمت الإعادة', nothingToUndo: 'مفيش حاجة نتراجع عنها',
    nothingToRedo: 'مفيش حاجة نعيدها', emptyProjects: 'مفيش مشاريع محفوظة لسه',
    confirmDeleteProject: 'تحذف المشروع ده؟', confirmNewDoc: 'هتفتح مستند جديد وتقفل الحالي؟',
    autosave: 'حفظ تلقائي', lastSaved: 'آخر حفظ', layerType: 'النوع', noSelection: 'مفيش تحديد',
    scale: 'التحجيم', rotation: 'التدوير', posX: 'X', posY: 'Y', resetTransform: 'تصفير التحويل',
    notYet: 'لسه — مش مبني', phase1: 'كل اللي تحت «الميزات» شغال فعلًا ومتجرّب، واللي مش موجود مكتوب صريح تحت', features: 'الميزات',
    implemented: 'شغال', tested: 'متجرب', partial: 'جزئي', notStarted: 'لسه',
    layersCount: 'طبقات', exportJpegQuality: 'جودة JPG', fileName: 'اسم الملف',
    addRaster: 'طبقة رسم', addText: 'طبقة نص', addShape: 'طبقة شكل', addImage: 'طبقة صورة',
    up: 'فوق', down: 'تحت', historySteps: 'خطوات التراجع', docInfo: 'بيانات المستند',
    loadFailed: 'فشل الفتح', saveFailed: 'فشل الحفظ', browserNoIdb: 'المتصفح مش مدعّم للحفظ المحلي',
    tipPinch: 'قرّب/باعد بإصبعين للتكبير', tipPan: 'اسحب بإصبعين للتحريك',
    curveHint: 'اسحب النقط على المنحنى', addPoint: 'ضغطة تضيف نقطة', removePoint: 'ضغطة مطولة تشيل نقطة',
    applied: 'اتطبق', noAdjust: 'مفيش تعديل', resetAdjust: 'تصفير التعديلات',
    pickColor: 'اختار لون', invalidNumber: 'رقم غير صحيح', layerAdded: 'الطبقة اتضافت',
    layerDeleted: 'الطبقة اتحذفت', selectToolFirst: 'اختار أداة الأول',
    paintNeedsRaster: 'عملتلك طبقة رسم جديدة — الطبقة اللي كنت عليها مش طبقة رسم'
  },
  en: {
    appName: 'Pixexls', menu: 'Menu', undo: 'Undo', redo: 'Redo', close: 'Close',
    saved: 'Saved', saving: 'Saving…', saveError: 'Save failed', savedHint: 'Save state',
    tools: 'Tools', move: 'Move', brush: 'Brush', eraser: 'Eraser', selectRect: 'Rect select',
    lasso: 'Lasso', text: 'Text', shape: 'Shapes', eyedropper: 'Eyedropper', hand: 'Pan view',
    size: 'Size', hardness: 'Hardness', opacity: 'Opacity', color: 'Color', fill: 'Fill',
    stroke: 'Stroke', strokeWidth: 'Stroke width', font: 'Font', fontSize: 'Font size',
    align: 'Align', direction: 'Text direction', left: 'Left', center: 'Center', right: 'Right',
    rtl: 'Arabic (RTL)', ltr: 'English (LTR)', rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line',
    layers: 'Layers', addLayer: 'Add layer', deleteLayer: 'Delete', duplicateLayer: 'Duplicate', copyLayerToPages: 'Copy to pages', pasteLayers: 'Paste layer', pasteLayersHint: 'A copied layer pastes into any page or project, with a fresh name and a 24 px offset', layersCopied: 'Layer copied — open any page and paste it', layersPasted: 'Layer pasted on this page', layersPastedOnPage: 'Layer pasted on the page you picked', pageDuplicated: 'Page copied with its layers and groups', copyImage: 'Copy image', copyImageHint: 'Puts the design on the clipboard as a PNG, ready to paste anywhere', imageCopied: 'Image copied — paste it anywhere', copyImageUnsupported: 'This browser does not allow clipboard images — use Export PNG', marginPx: 'Margin (px)', cropToArtwork: 'Crop to artwork', cropToArtworkHint: 'Makes the document exactly the artwork (plus the margin) instead of the empty space', croppedToArtwork: 'Canvas cropped to the artwork', noArtwork: 'No visible artwork to crop to', expandCanvas: 'Expand canvas', expandHint: 'Adds a margin around the design on every side, with the layers staying where they are', canvasExpanded: 'Canvas expanded by the margin', noMargin: 'Enter a margin above zero', cropToSelection: 'Crop canvas to selection', cropToSelectionHint: 'Makes the document exactly the selection, with every layer staying where it is', croppedToSelection: 'Canvas cropped to the selection', cropNeedsSelection: 'Make a rectangular selection first (the select tool)', flipLayerH: 'Flip horizontally', flipLayerV: 'Flip vertically', layerFlipped: 'Layer flipped', bringToFront: 'Bring to front', sendToBack: 'Send to back', movedToFront: 'The layer is now on top', movedToBack: 'The layer is now at the bottom', lockAll: 'Lock all', unlockAll: 'Unlock all', hideAll: 'Hide all', showAll: 'Show all', allLocked: 'Every layer is locked', allUnlocked: 'Lock removed from every layer', allHidden: 'Every layer is hidden', allShown: 'Every layer is visible', nothingChanged: 'Nothing changed — it was already like that', coverCanvas: 'Cover canvas', containCanvas: 'Contain in canvas', coverHint: 'Scales the layer until it fills the whole document (edges run past it)', containHint: 'Scales the layer down until it fits inside the document, nothing cropped', fittedCover: 'The layer now fills the document', fittedContain: 'The whole layer fits inside the document', trimToContent: 'Trim to content', trimHint: 'Removes the empty margin around the artwork so the layer is exactly the artwork', trimmed: 'Trimmed to the artwork', trimNothing: 'Nothing to trim — the layer is already tight', rasterOnly: 'This works on raster layers only', rasterize: 'Rasterize', rasterizeHint: 'Bakes the text or shape into pixels exactly as it looks — position, size and effects stay, the text stops being editable', rasterized: 'The layer is now an image', alreadyRaster: 'This layer is already an image', copyStyle: 'Copy style', pasteStyle: 'Paste style', copyStyleHint: 'Copies effects, blend, opacity, filters and adjustments — not the content or the position', pasteStyleHint: 'Applies the style to this layer (or the selected layers) without touching its text or position', styleCopied: 'Layer style copied', stylePasted: 'Style pasted on the layer', pasteInto: 'Paste into', pastePageHint: 'Pick a page and the copied layer lands there without leaving this one',
    adjustments: 'Color adjustments', transform: 'Scale & transform', document: 'Document',
    projects: 'Projects', plugins: 'Plugins', promptBuilder: 'Prompt builder', scene3d: '3D', aiAssistant: 'AI assistant', settingsIO: 'Move settings', assistantChat: 'Assistant', about: 'About', status: 'Feature status',
    brightness: 'Brightness', contrast: 'Contrast', saturation: 'Saturation', hue: 'Hue',
    levels: 'Levels', curves: 'Curves', reset: 'Reset', apply: 'Apply',
    blackPoint: 'Black', whitePoint: 'White', gamma: 'Gamma', outputBlack: 'Out black', outputWhite: 'Out white',
    newDoc: 'New document', width: 'Width', height: 'Height', background: 'Background',
    transparent: 'Transparent', solidColor: 'Color', preset: 'Preset', custom: 'Custom',
    create: 'Create', cancel: 'Cancel', save: 'Save', open: 'Open', delete: 'Delete', rename: 'Rename',
    exportPng: 'Export PNG', exportJpg: 'Export JPG', importImage: 'Import image',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomFit: 'Fit', selectAll: 'Select all',
    deselect: 'Deselect', toolOptions: 'Tool options', locked: 'Locked', visible: 'Visible',
    blendMode: 'Blend mode', normal: 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay',
    darken: 'Darken', lighten: 'Lighten', colorDodge: 'Color dodge', colorBurn: 'Color burn',
    hardLight: 'Hard light', softLight: 'Soft light', difference: 'Difference', exclusion: 'Exclusion',
    hueBlend: 'Hue', saturationBlend: 'Saturation', colorBlend: 'Color', luminosityBlend: 'Luminosity',
    noLayer: 'No layer selected', lockedLayer: 'Layer is locked', projectSaved: 'Project saved',
    projectLoaded: 'Project loaded', exported: 'Exported', imported: 'Image added',
    undoDone: 'Undone', redoDone: 'Redone', nothingToUndo: 'Nothing to undo',
    nothingToRedo: 'Nothing to redo', emptyProjects: 'No saved projects yet',
    confirmDeleteProject: 'Delete this project?', confirmNewDoc: 'Open a new document and close the current one?',
    autosave: 'Autosave', lastSaved: 'Last saved', layerType: 'Type', noSelection: 'No selection',
    scale: 'Scale', rotation: 'Rotation', posX: 'X', posY: 'Y', resetTransform: 'Reset transform',
    notYet: 'Not built yet', phase1: 'Everything under Features really works and is tested; what is missing is listed below', features: 'Features',
    implemented: 'Implemented', tested: 'Tested', partial: 'Partial', notStarted: 'Not started',
    layersCount: 'layers', exportJpegQuality: 'JPG quality', fileName: 'File name',
    addRaster: 'Paint layer', addText: 'Text layer', addShape: 'Shape layer', addImage: 'Image layer',
    up: 'Up', down: 'Down', historySteps: 'Undo steps', docInfo: 'Document info',
    loadFailed: 'Load failed', saveFailed: 'Save failed', browserNoIdb: 'Local storage is unavailable',
    tipPinch: 'Pinch with two fingers to zoom', tipPan: 'Drag with two fingers to pan',
    curveHint: 'Drag the points on the curve', addPoint: 'Tap adds a point', removePoint: 'Long press removes a point',
    applied: 'Applied', noAdjust: 'No adjustment', resetAdjust: 'Reset adjustments',
    pickColor: 'Pick a color', invalidNumber: 'Invalid number', layerAdded: 'Layer added',
    layerDeleted: 'Layer deleted', selectToolFirst: 'Pick a tool first',
    paintNeedsRaster: 'Added a picture layer for you — the layer you were on is not a picture layer'
  }
};

// ---------- the localisation system (req. 144) ----------
// A language is a locale record plus a dictionary. Adding one is a record here and a dictionary
// below: nothing in the UI asks "is this Arabic or English?" any more, it asks the locale for its
// direction, its font stack and its number/date format.
export const LOCALES = [
  { id: 'ar', name: 'العربية', dir: 'rtl', intl: 'ar-EG', font: 'Cairo, "Noto Kufi Arabic", system-ui, sans-serif' },
  { id: 'en', name: 'English', dir: 'ltr', intl: 'en-GB', font: 'Cairo, system-ui, -apple-system, sans-serif' },
  // French is written but not finished (166 of 603 strings). A language offered at 28% is a promise
  // the interface does not keep, so it stays out of the list until it is complete — the dictionary and
  // the menu map stay in the tree, ready. `available: false` is what the panel and setLang honour.
  { id: 'fr', name: 'Français', dir: 'ltr', intl: 'fr-FR', font: 'Cairo, system-ui, -apple-system, sans-serif', available: false }
];

export function localeById(id) {
  return LOCALES.find((l) => l.id === id) || LOCALES[0];
}

let lang = 'ar';
const listeners = new Set();

export function setLang(next) {
  const found = LOCALES.find((l) => l.id === next);
  const locale = found && found.available !== false ? found : null;
  lang = locale ? locale.id : 'ar';
  const active = localeById(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = active.dir;
  try { document.documentElement.style.setProperty('font-family', active.font); } catch { /* no root */ }
  for (const fn of listeners) fn(lang);
}
export function getLang() { return lang; }
// Fallback chain: the language, then English, then Arabic, then the key itself. A half-translated
// language shows real words, never a raw key.
export function t(key) {
  return dict[lang]?.[key] ?? dict.en[key] ?? dict.ar[key] ?? key;
}
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// Numbers and dates follow the language, not the browser: a French screen shows 1 234,5 and 29/12/2026.
export function n(value, opts = {}) {
  try { return new Intl.NumberFormat(localeById(lang).intl, opts).format(Number(value) || 0); } catch { return String(value); }
}
export function d(value, opts = { dateStyle: 'short' }) {
  try { return new Intl.DateTimeFormat(localeById(lang).intl, opts).format(value instanceof Date ? value : new Date(value)); } catch { return String(value); }
}

// How much of the interface a language really covers — counted from the dictionaries, not guessed.
export function coverage({ includeUnavailable = false } = {}) {
  const base = Object.keys(dict.ar);
  return LOCALES.filter((l) => includeUnavailable || l.available !== false).map((l) => {
    const table = dict[l.id] || {};
    const done = base.filter((k) => Object.prototype.hasOwnProperty.call(table, k) && table[k]).length;
    return { id: l.id, name: l.name, dir: l.dir, total: base.length, done, percent: Math.round((done / base.length) * 100) };
  });
}

// Phase 2 additions (kept in one place so the dictionaries above stay readable).
Object.assign(dict.ar, { preflightMenu: 'فحص الطباعة', ocrLayerAdded: 'النص المستخرج اتحط طبقة نص على الكانفس — تراجع واحد بيشيلها', ocrPanel: 'استخرج النص (OCR)', ocrRun: 'استخرج النص', ocrCopy: 'انسخ النص', ocrAsLayer: 'حطها طبقة نص', ocrFromLayer: 'استخرج من الطبقة المفتوحة', ocrHonest: 'التعرّف على العربي مش مثالي — الأرقام والرموز الصغيرة بتتكسّر، راجع النص قبل ما تستخدمه.',
  raster: 'رسم', image: 'صورة', wand: 'سحرية', filters: 'الفلاتر', mask: 'الماسك',
  blur: 'بلور', sharpen: 'شارب', glow: 'توهج', noise: 'حبيبات', vignette: 'فينييت',
  bgRemove: 'إزالة الخلفية', bgEdges: 'امسح من الحواف', bgSeed: 'امسح من نقطة',
  tolerance: 'حساسية اللون', feather: 'نعومة الحواف', bgDone: 'الخلفية اتشالت',
  bgNothing: 'مفيش حاجة اتشالت — جرّب حساسية أعلى', addMask: 'إضافة ماسك',
  removeMask: 'حذف الماسك', invertMask: 'عكس الماسك', resetMask: 'تصفير الماسك',
  editMask: 'رسم في الماسك', maskHint: 'الفرشاة تظهر · الممحاة تخفي',
  resetFilters: 'تصفير الفلاتر', maskNeeded: 'مفيش ماسك على الطبقة'
});
Object.assign(dict.en, { preflightMenu: 'Print preflight', ocrLayerAdded: 'The extracted text was added as a text layer - one undo removes it', ocrPanel: 'Extract text (OCR)', ocrRun: 'Extract text', ocrCopy: 'Copy text', ocrAsLayer: 'Add as a text layer', ocrFromLayer: 'Extract from the open layer', ocrHonest: 'Arabic recognition is not perfect - small digits and symbols break. Check the text before you use it.',
  raster: 'Paint', image: 'Image', wand: 'Wand', filters: 'Filters', mask: 'Mask',
  blur: 'Blur', sharpen: 'Sharpen', glow: 'Glow', noise: 'Grain', vignette: 'Vignette',
  bgRemove: 'Remove background', bgEdges: 'Remove from edges', bgSeed: 'Remove from a point',
  tolerance: 'Colour tolerance', feather: 'Edge softness', bgDone: 'Background removed',
  bgNothing: 'Nothing selected — try a higher tolerance', addMask: 'Add mask',
  removeMask: 'Delete mask', invertMask: 'Invert mask', resetMask: 'Clear mask',
  editMask: 'Paint in mask', maskHint: 'Brush shows · eraser hides',
  resetFilters: 'Reset filters', maskNeeded: 'This layer has no mask'
});

Object.assign(dict.ar, {
  exportedButEmpty: 'اتصدّر — بس التصميم فاضي، مفيش طبقات ظاهرة',
  exportLowContrast: 'اتصدّر — بس مش هيبان: المحتوى قريب جدًا من لون الخلفية. جرّب تصدير بخلفية شفافة أو غيّر لون النص',
  templatesLoaded: 'القوالب اتحدّثت',
  noDoc: 'افتح مستند الأول',
  exportPsd: 'تصدير PSD', exportSvg: 'تصدير SVG (صورة مدمجة)', exportPdf: 'تصدير PDF (صورة)',
  exportHint: 'PSD بيطلع بطبقاته (اسم/شفافية/بلند/إخفاء) — النص والأشكال بيتبقوا صور داخل الطبقة. SVG بيطلع متجهات للنص والأشكال. PDF صفحة واحدة مسطّحة للطباعة.'
});
Object.assign(dict.en, {
  exportedButEmpty: 'Exported — but the design is empty, no visible layers',
  exportLowContrast: 'Exported — but it will not show: the content is too close to the background colour. Try a transparent background or change the text colour',
  templatesLoaded: 'Templates updated',
  noDoc: 'Open a document first',
  exportPsd: 'Export PSD', exportSvg: 'Export SVG (embedded image)', exportPdf: 'Export PDF (image)',
  exportHint: 'PSD keeps every layer (name/opacity/blend/visibility); text and shapes are baked inside their layer. SVG stays vector for text and shapes. PDF is one flattened print page.'
});

Object.assign(dict.ar, {
  pen: 'قلم', closePath: 'إغلاق المسار', deleteNode: 'حذف نقطة', finishPath: 'إنهاء',
  pathNeedsNodes: 'محتاج نقطتين على الأقل', pathHint: 'اضغط لإضافة نقطة، واسحب لتحديد انحناء'
});
Object.assign(dict.en, {
  pen: 'Pen', closePath: 'Close path', deleteNode: 'Delete point', finishPath: 'Finish',
  pathNeedsNodes: 'Needs at least two points', pathHint: 'Tap to add a point, drag to bend it'
});

Object.assign(dict.ar, {
  inlineStyle: 'تنسيق جزء من النص', inlineHint: 'علّم على جزء من النص في الصندوق فوق، وبعدين اختار التنسيق',
  applyToSelection: 'تطبيق على المعلَّم', clearFormat: 'مسح التنسيق',
  selectTextFirst: 'علّم على جزء من النص الأول'
});
Object.assign(dict.en, {
  inlineStyle: 'Style part of the text', inlineHint: 'Select part of the text above, then pick a style',
  applyToSelection: 'Apply to selection', clearFormat: 'Clear formatting',
  selectTextFirst: 'Select some text first'
});

Object.assign(dict.ar, {
  smartObject: 'Smart Object', makeSmart: 'تحويل لـ Smart Object', replaceSource: 'استبدال الصورة',
  detachSmart: 'فصل', smartHint: 'الصورة بتحفظ أصلها — الاستبدال بيحدّث كل النسخ المترابطة، والتحجيم مش بيبوّظ الجودة.',
  smartDone: 'بقى Smart Object', smartReplaced: 'الصورة اتستبدلت', alreadySmart: 'دي Smart Object بالفعل',
  notSmart: 'الطبقة مش Smart Object', notImage: 'الطبقة مش صورة'
});
Object.assign(dict.en, {
  smartObject: 'Smart Object', makeSmart: 'Convert to Smart Object', replaceSource: 'Replace image',
  detachSmart: 'Detach', smartHint: 'The original image is kept — replacing updates every linked copy, and scaling never re-compresses it.',
  smartDone: 'Converted to Smart Object', smartReplaced: 'Image replaced', alreadySmart: 'Already a Smart Object',
  notSmart: 'This layer is not a Smart Object', notImage: 'This layer is not an image'
});

Object.assign(dict.ar, { motionBlur: 'موشن بلور', angle: 'الزاوية', gradMap: 'تدرّج خريطة', shadowColor: 'لون الظل', highlightColor: 'لون الضوء' });
Object.assign(dict.en, { motionBlur: 'Motion blur', angle: 'Angle', gradMap: 'Gradient map', shadowColor: 'Shadow colour', highlightColor: 'Highlight colour' });

Object.assign(dict.ar, { shapeLibrary: 'مكتبة الأشكال', shapeLibraryHint: 'الشكل بيتضاف كمسار قابل للتعديل — حرّك نقطه زي أي مسار.', points: 'نقطة', shapeInserted: 'الشكل اتضاف' });
Object.assign(dict.en, { shapeLibrary: 'Shape library', shapeLibraryHint: 'Each shape is an editable path — move its points like any path.', points: 'points', shapeInserted: 'Shape added' });

Object.assign(dict.ar, { selNew: 'تحديد جديد', selAdd: 'إضافة', selSub: 'طرح' });
Object.assign(dict.en, { selNew: 'New', selAdd: 'Add', selSub: 'Subtract' });

Object.assign(dict.ar, { denoise: 'تقليل التشويش', clarity: 'وضوح (Clarity)', cropDoc: 'قص المستند على التحديد', cropped: 'اتقص', noSelectionCrop: 'حدّد منطقة الأول', selectionTooSmall: 'التحديد صغير أوي' });
Object.assign(dict.en, { denoise: 'Denoise', clarity: 'Clarity', cropDoc: 'Crop document to selection', cropped: 'Cropped', noSelectionCrop: 'Select an area first', selectionTooSmall: 'Selection is too small' });

Object.assign(dict.ar, { templates: 'قوالب جاهزة', templatesHint: 'القالب بيفتح مستند جديد بطبقات حقيقية — عدّل فيها زي أي تصميم.', templateLoaded: 'القالب اتفتح' });
Object.assign(dict.en, { templates: 'Templates', templatesHint: 'A template opens a new document with real layers you can edit freely.', templateLoaded: 'Template loaded' });

Object.assign(dict.ar, { perspective: 'تصحيح المنظور', perspHint: 'اضغط «ابدأ» واسحب الأركان الأربعة على حدود الصورة، وبعدين «تطبيق».', perspStart: 'ابدأ التحديد', perspApply: 'تطبيق', perspActive: 'التحديد شغال — اسحب الأركان', perspDrag: 'اسحب الأركان الأربعة', perspDone: 'المنظور اتصحّح', perspFailed: 'مقدرتش أحسب التحويل', noPersp: 'ابدأ التحديد الأول' });
Object.assign(dict.ar, { faceSwap: 'تبديل وش', faceSwapHint: 'صورة الوش اللي عايز تنقله + الصورة اللي فيها الوش المستهدف. بياخد من ٣٠ لـ ١٠٠ ثانية حسب الجودة، والسيرفر المجاني ممكن يكون نايم.', faceSwapFace: 'صورة الوش (المصدر)', faceSwapTarget: 'الصورة الهدف', faceSwapUseLayer: 'استخدم الطبقة المفتوحة كصورة هدف', faceSwapNoLayer: 'افتح صورة الأول أو اختار ملف', faceSwapQuality: 'الجودة', faceSwapWhichFace: 'الوش رقم كام في الصورة الهدف؟', faceSwapRestore: 'قوة ترميم الوش', faceSwapTryingBackup: 'بيجرّب السيرفر الاحتياطي', faceSwapQualityOptionDown: 'جودة (متوقفة - سيرفرهم معطّل؛ هتشتغل لوحدها لما يتصلح)', faceSwapQualityDown: 'الجودة العالية (hyperSwap + GPEN) متوقفة على سيرفر خارجي معطّل عندهم — الشغّال دلوقتي الاحتياطي (~٧ ثواني، جودة أقل).', videoTrim: 'قص كليب فيديو', videoLayer: 'كليب فيديو في التصميم', vlFrameAdded: 'الفريم اتضاف كطبقة', vtAddedAsLayer: 'الكليب اتضاف كطبقة في التصميم', vtFrameAdded: 'الفريم اتضاف كطبقة', faceSwapStart: 'ابدأ التبديل', faceSwapUploading: 'بيرفع الصورتين…', faceSwapWorking: 'شغّال…', faceSwapSeconds: 'ثانية', faceSwapEstimate: 'تقدير بالوقت — السيرفر مش بيبعت نسبة', faceSwapResult: 'النتيجة', faceSwapApply: 'طبّق كاقتراح', faceSwapDiscard: 'امسح', faceSwapNeedFace: 'اختار صورة الوش الأول', faceSwapNeedTarget: 'اختار الصورة الهدف أو افتح صورة', faceSwapDone: 'خلص', faceSwapApplied: 'التبديل اتطبّق — خطوة تراجع واحدة', faceSwapDiscarded: 'اتمسحت', faceSwapFailed: 'مقدرتش أطبّق', faceSwapAsNewLayer: 'النتيجة اتضافت كطبقة جديدة (مفيش صورة مفتوحة تتبدل)', faceSwapBackupNote: 'اتعمل على السيرفر الاحتياطي — أسرع بس جودة أقل' });
Object.assign(dict.en, { perspective: 'Perspective', perspHint: 'Tap Start and drag the four corners onto the photo edges, then Apply.', perspStart: 'Start', perspApply: 'Apply', perspActive: 'Selection active — drag the corners', perspDrag: 'Drag the four corners', perspDone: 'Perspective corrected', perspFailed: 'Could not compute the transform', noPersp: 'Start the selection first' });
Object.assign(dict.en, { faceSwap: 'Face swap', faceSwapHint: 'The face you want to move, plus the photo it should land in. Takes 30-100s depending on quality; the free server may be asleep.', faceSwapFace: 'Face photo (source)', faceSwapTarget: 'Target photo', faceSwapUseLayer: 'Use the open layer as the target photo', faceSwapNoLayer: 'Open a photo first, or pick a file', faceSwapQuality: 'Quality', faceSwapWhichFace: 'Which face in the target?', faceSwapRestore: 'Face restore strength', faceSwapTryingBackup: 'trying the backup server', faceSwapQualityOptionDown: 'Quality (down - their server is broken; works by itself when fixed)', faceSwapQualityDown: 'The high quality path (hyperSwap + GPEN) is down on their server - the backup (~7s, lower quality) is what runs.', videoTrim: 'Cut a video clip', videoLayer: 'Video clip in the design', vlFrameAdded: 'Frame added as a layer', vtAddedAsLayer: 'The clip was added to the design as a layer', vtFrameAdded: 'Frame added as a layer', faceSwapStart: 'Swap faces', faceSwapUploading: 'Uploading both photos…', faceSwapWorking: 'Working…', faceSwapSeconds: 's', faceSwapEstimate: 'time estimate - the server sends no percentage', faceSwapResult: 'Result', faceSwapApply: 'Apply as a suggestion', faceSwapDiscard: 'Discard', faceSwapNeedFace: 'Pick the face photo first', faceSwapNeedTarget: 'Pick the target photo or open one', faceSwapDone: 'Done', faceSwapApplied: 'Swap applied - one undo step', faceSwapDiscarded: 'Discarded', faceSwapFailed: 'Could not apply', faceSwapAsNewLayer: 'The result was added as a new layer (no open photo to replace)', faceSwapBackupNote: 'done on the backup server - faster, lower quality' });

Object.assign(dict.ar, { mergeDown: 'دمج لأسفل', flatten: 'تسطيح الكل', merged: 'اتدمجت', flattened: 'اتسطّحت', noLayerBelow: 'مفيش طبقة تحتها', nothingToFlatten: 'محتاج طبقتين على الأقل' });
Object.assign(dict.en, { mergeDown: 'Merge down', flatten: 'Flatten all', merged: 'Merged', flattened: 'Flattened', noLayerBelow: 'No layer below', nothingToFlatten: 'Needs at least two layers' });

Object.assign(dict.ar, { history: 'خطوات العمل', versionHistory: 'سجل الإصدارات', versionLabel: 'اسم النسخة (اختياري)', saveVersion: 'حفظ نسخة', noVersions: 'مفيش نسخ محفوظة', untitledVersion: 'نسخة بدون اسم', restore: 'استرجاع', versionSaved: 'النسخة اتحفظت', versionRestored: 'النسخة اترجعت' });
Object.assign(dict.en, { history: 'History', versionHistory: 'Version history', versionLabel: 'Version name (optional)', saveVersion: 'Save version', noVersions: 'No saved versions yet', untitledVersion: 'Untitled version', restore: 'Restore', versionSaved: 'Version saved', versionRestored: 'Version restored' });

Object.assign(dict.ar, { newGroup: 'مجموعة جديدة', group: 'المجموعة', noGroup: 'بدون مجموعة', groupName: 'اسم المجموعة', ungroup: 'فك المجموعة', collapseGroup: 'اقفل المجموعة', expandGroup: 'افتح المجموعة', groupCreated: 'اتعملت مجموعة جديدة', groupHint: 'المجموعة بتخلي الطبقات تتقفل وتتخفي وتتحرك مع بعض.' });
Object.assign(dict.en, { newGroup: 'New group', group: 'Group', noGroup: 'No group', groupName: 'Group name', ungroup: 'Ungroup', collapseGroup: 'Collapse group', expandGroup: 'Expand group', groupCreated: 'Group created', groupHint: 'A group folds, hides and moves its layers together.' });

Object.assign(dict.ar, { layerEffects: 'تأثيرات الطبقة', dropShadow: 'ظل', outline: 'حدود', outerGlow: 'توهج خارجي', resetEffects: 'إلغاء التأثيرات', blurAmount: 'نعومة', offsetY: 'الإزاحة لتحت', width: 'العرض', effectsHint: 'التأثيرات غير مدمّرة — بتظهر في الشاشة وفي التصدير، وتقدر تشيلها في أي وقت.' });
Object.assign(dict.en, { layerEffects: 'Layer effects', dropShadow: 'Drop shadow', outline: 'Outline', outerGlow: 'Outer glow', resetEffects: 'Clear effects', blurAmount: 'Softness', offsetY: 'Offset Y', width: 'Width', effectsHint: 'Effects are non-destructive: they show on screen and in exports, and you can remove them any time.' });

Object.assign(dict.ar, { clone: 'نسخ ومعالجة', cloneStamp: 'ختم النسخ', spotHeal: 'معالجة البقع', clonePickSource: 'حدد المصدر', cloneTapSource: 'دوس على المكان اللي هتنسخ منه', cloneSource: 'المصدر', cloneNoSource: 'لسه مفيش', cloneSourceSet: 'المصدر اتحدد', clonePickSourceFirst: 'حدد المصدر الأول' });
Object.assign(dict.en, { clone: 'Clone & heal', cloneStamp: 'Clone stamp', spotHeal: 'Spot heal', clonePickSource: 'Pick source', cloneTapSource: 'Tap the spot to copy from', cloneSource: 'Source', cloneNoSource: 'not set', cloneSourceSet: 'Source set', clonePickSourceFirst: 'Pick a source first' });

Object.assign(dict.ar, { canvasTransform: 'تحويلات اللوحة', scaleContent: 'مع تحجيم المحتوى', applyResize: 'تطبيق المقاس', rotateCw: 'تدوير ↻', rotateCcw: 'تدوير ↺', flipH: 'قلب أفقي', flipV: 'قلب رأسي', canvasResized: 'مقاس اللوحة اتغيّر', canvasRotated: 'اللوحة اتلفّت', masksDropped: 'الأقنعة على الطبقات المتجهة اتشالت بعد التحويل', canvasTransformHint: 'التدوير والقلب بيأثروا على كل الطبقات، والتراجع بيرجّعهم.' });
Object.assign(dict.en, { canvasTransform: 'Canvas transforms', scaleContent: 'Scale content', applyResize: 'Apply size', rotateCw: 'Rotate ↻', rotateCcw: 'Rotate ↺', flipH: 'Flip horizontal', flipV: 'Flip vertical', canvasResized: 'Canvas resized', canvasRotated: 'Canvas rotated', masksDropped: 'Masks on vector layers were cleared by the transform', canvasTransformHint: 'Rotate and flip apply to every layer; undo brings them back.' });

Object.assign(dict.ar, { multiSelect: 'تحديد متعدد', alignDistribute: 'محاذاة وتوزيع', alignLeft: 'يسار', alignCenterH: 'توسيط أفقي', alignRight: 'يمين', alignTop: 'فوق', alignCenterV: 'توسيط رأسي', alignBottom: 'تحت', distributeH: 'توزيع أفقي', distributeV: 'توزيع رأسي', selectAllLayers: 'تحديد الكل', clearSelection: 'إلغاء التحديد', layersAligned: 'الطبقات اتحاذت', layersDistributed: 'الطبقات اتوزّعت', needThreeLayers: 'محتاج ٣ طبقات على الأقل للتوزيع', alignHint: 'المحاذاة بتتم على حدود اللوحة. مع التحديد المتعدد، السحب على اللوحة بيحرّك كل الطبقات المحددة مع بعض.' });
Object.assign(dict.en, { multiSelect: 'Multi-select', alignDistribute: 'Align & distribute', alignLeft: 'Left', alignCenterH: 'Center H', alignRight: 'Right', alignTop: 'Top', alignCenterV: 'Center V', alignBottom: 'Bottom', distributeH: 'Distribute H', distributeV: 'Distribute V', selectAllLayers: 'Select all', clearSelection: 'Clear selection', layersAligned: 'Layers aligned', layersDistributed: 'Layers distributed', needThreeLayers: 'Pick at least 3 layers to distribute', alignHint: 'Aligning uses the canvas edges. With a multi-selection, dragging on the canvas moves every selected layer together.' });

// Reason codes that used to reach the user as raw English keys.
Object.assign(dict.ar, { noSelection: 'محتاج تحديد الأول', noLayer: 'محتاج طبقة مختارة الأول', needTwoLayers: 'اختار طبقتين أو أكتر', needThreeLayers: 'محتاج ٣ طبقات على الأقل للتوزيع', emptyResult: 'النتيجة فاضية — الشكلين مش متقاطعين', noSelectionCrop: 'محتاج تحديد الأول عشان تقص', notSmart: 'الطبقة دي مش كائن ذكي', noImage: 'مفيش صورة في الطبقة دي', noFrames: 'مفيش إطارات في التايم لاين', selectionToLayerDone: 'التحديد بقى طبقة جديدة', filledSelection: 'التحديد اتملى', selectionInverted: 'التحديد اتعكس', selectionRestored: 'التحديد رجع زي ما كان', layerAdded: 'الطبقة اتضافت', noActiveLayer: 'اختار طبقة الأول', emptySelection: 'التحديد فاضي' });
Object.assign(dict.en, { noSelection: 'Make a selection first', noLayer: 'Select a layer first', needTwoLayers: 'Pick two layers or more', needThreeLayers: 'Pick at least 3 layers to distribute', emptyResult: 'Nothing left — the shapes do not overlap', noSelectionCrop: 'Make a selection first to crop', notSmart: 'That layer is not a smart object', noImage: 'That layer has no image', noFrames: 'The timeline has no frames', selectionToLayerDone: 'Selection is now a layer', filledSelection: 'Selection filled', selectionInverted: 'Selection inverted', selectionRestored: 'Selection restored', layerAdded: 'Layer added', noActiveLayer: 'Select a layer first', emptySelection: 'The selection is empty' });

Object.assign(dict.ar, { letterSpacing: 'تباعد الحروف', lineSpacing: 'تباعد الأسطر', verticalAlign: 'المحاذاة الرأسية', top: 'فوق', bottom: 'تحت' });
Object.assign(dict.en, { letterSpacing: 'Letter spacing', lineSpacing: 'Line spacing', verticalAlign: 'Vertical align', top: 'Top', bottom: 'Bottom' });

Object.assign(dict.ar, { letterSpacingArabicNote: 'ملاحظة: تباعد الحروف بيتطبّق على الحروف المنفصلة (اللاتيني والأرقام) — العربي المتصل مش بيتغيّر شكله لأنه بيلتزم بالوصل.' });
Object.assign(dict.en, { letterSpacingArabicNote: 'Note: letter spacing applies to detached letters (Latin and digits). Connected Arabic keeps its joined shape.' });

Object.assign(dict.ar, { showGrid: 'الشبكة', snapToGrid: 'محاذاة للشبكة', gridSize: 'مقاس الشبكة' });
Object.assign(dict.en, { showGrid: 'Grid', snapToGrid: 'Snap to grid', gridSize: 'Grid size' });

Object.assign(dict.ar, { searchLayers: 'دوّر على طبقة بالاسم…', allLayers: 'الكل', hiddenLayers: 'مخفية', lockedLayers: 'مقفولة', textLayers: 'نصوص', shapeLayers: 'أشكال', imageLayers: 'صور', smartLayers: 'Smart', showingLayers: 'ظاهر', noMatchingLayers: 'مفيش طبقات مطابقة للفلتر' });
Object.assign(dict.en, { searchLayers: 'Search layers by name…', allLayers: 'All', hiddenLayers: 'Hidden', lockedLayers: 'Locked', textLayers: 'Text', shapeLayers: 'Shapes', imageLayers: 'Images', smartLayers: 'Smart', showingLayers: 'Showing', noMatchingLayers: 'No layers match this filter' });

Object.assign(dict.ar, { looks: 'لوكات جاهزة', clearLook: 'إلغاء اللوك', looksHint: 'كل لوك بيضبط التعديلات والفلاتر مع بعض في ضغطة — وكلها غير مدمّرة، فتقدر تشيلها في أي وقت.', lookApplied: 'اللوك اتطبق', lookCleared: 'اللوك اتشال' });
Object.assign(dict.en, { looks: 'Looks', clearLook: 'Clear look', looksHint: 'Each look sets the adjustments and filters together in one tap, all non-destructive, so you can remove it any time.', lookApplied: 'Look applied', lookCleared: 'Look cleared' });

Object.assign(dict.ar, { saveProjectFile: 'حفظ ملف المشروع', openProjectFile: 'فتح ملف مشروع', projectFileHint: 'ملف .pixexls.json فيه المشروع كله بطبقاته — تحفظه على جهازك وتفتحه على أي جهاز تاني.', projectFileSaved: 'ملف المشروع اتحفظ', projectOpened: 'المشروع اتفتح', notProjectFile: 'ده مش ملف مشروع بيكسلز', notJsonFile: 'الملف مش JSON صالح' });
Object.assign(dict.en, { saveProjectFile: 'Save project file', openProjectFile: 'Open project file', projectFileHint: 'A .pixexls.json file holds the whole project with its layers — keep it on your device and open it anywhere.', projectFileSaved: 'Project file saved', projectOpened: 'Project opened', notProjectFile: 'That is not a Pixexls project file', notJsonFile: 'That file is not valid JSON' });

Object.assign(dict.ar, { export: 'تصدير', comingSoon: 'ده الجزء ده لسه مش مبني — قريبًا' });
Object.assign(dict.en, { export: 'Export', comingSoon: 'This part is not built yet — coming soon' });

Object.assign(dict.ar, {
  pathFromSelection: 'اتعمل مسار من التحديد',
  selectionFromPath: 'المسار اتحوّل لتحديد',
  noSelection: 'مفيش تحديد — اعمل تحديد الأول',
  pathTooFewNodes: 'المسار محتاج ٣ عُقد على الأقل',
  noPath: 'مفيش مسار محدد'
});
Object.assign(dict.en, {
  pathFromSelection: 'Path created from the selection',
  selectionFromPath: 'Path turned into a selection',
  noSelection: 'No selection — make one first',
  pathTooFewNodes: 'A path needs at least 3 nodes',
  noPath: 'No path selected'
});

Object.assign(dict.ar, { pathNodeAdded: 'اتضافت عُقدة', pathNodeRemoved: 'اتشالت عُقدة', pathClosed: 'المسار اتقفل' });
Object.assign(dict.en, { pathNodeAdded: 'Node added', pathNodeRemoved: 'Node removed', pathClosed: 'Path closed' });

Object.assign(dict.ar, {
  copiedSelection: 'اتنسخ التحديد', cutSelectionDone: 'اتقص التحديد', pasted: 'اتلزق في طبقة جديدة',
  emptyClipboard: 'مفيش حاجة منسوخة — انسخ تحديد أو طبقة الأول', rasterOnly: 'القص شغال على الطبقات النقطية بس', noPixels: 'مفيش بكسلات في الطبقة'
});
Object.assign(dict.en, {
  copiedSelection: 'Selection copied', cutSelectionDone: 'Selection cut', pasted: 'Pasted as a new layer',
  emptyClipboard: 'Nothing copied yet — copy a selection or a layer first', rasterOnly: 'Cut works on raster layers only', noPixels: 'This layer has no pixels'
});

Object.assign(dict.ar, { filledSelection: 'اتعبّى التحديد', selectionToLayerDone: 'التحديد بقى طبقة جديدة' });
Object.assign(dict.en, { filledSelection: 'Selection filled', selectionToLayerDone: 'Selection moved to a new layer' });

Object.assign(dict.ar, { selectionInverted: 'التحديد اتعكس', selectionRestored: 'التحديد رجع زي الأول' });
Object.assign(dict.en, { selectionInverted: 'Selection inverted', selectionRestored: 'Selection restored' });

Object.assign(dict.ar, { sharedOk: 'اتفتحت قائمة المشاركة', shareDownloaded: 'المتصفح مش بيدعم المشاركة — نزّلنا الصورة', shareUnavailable: 'المشاركة مش متاحة في المتصفح ده' });
Object.assign(dict.en, { sharedOk: 'Share sheet opened', shareDownloaded: 'Sharing is not supported here — the PNG was downloaded', shareUnavailable: 'Sharing is not available in this browser' });
Object.assign(dict.ar, {
  gifExported: 'GIF اتصدّر', mp4Exported: 'MP4 اتصدّر', audioSet: 'الصوت اتضاف للخط الزمني', fxAllFrames: 'التأثير اتطبق على كل الإطارات', audioEmptyRange: 'القص فاضي — نهاية القص لازم تبقى بعد بدايته', mp4NeedsNetwork: 'محرّك MP4 محتاج إنترنت أول مرة (٣٣MB)',
  share: 'مشاركة', shareLink: 'لينك المشاركة', shareMakeLink: 'إنشاء لينك', shareCopyLink: 'نسخ اللينك',
  shareWorking: 'بيتجهّز…', shareCopied: 'اتنسخ ✓', shareCopyManual: 'حدّد وانسخ يدوي',
  shareLinkHint: 'اللينك بيشيل التصميم كله جوّاه — اللي يفتحه بيلاقي نسخة كاملة من تصميمك، من غير حساب ولا سيرفر.',
  shareLinkLimit: 'الحد الصادق: اللينك بيتحمّل في المتصفح زي أي عنوان، فلو التصميم فيه صور كتير اللينك بيطول وممكن بعض التطبيقات تقصّه — ساعتها استخدم تصدير ملف المشروع.',
  shareLinkSize: 'طول اللينك {n} حرف — كويس.',
  shareLinkTooLong: 'طول اللينك {n} حرف، وأكتر من {max} ممكن يتقص في الشات أو الإيميل. استخدم ملف المشروع بدل اللينك.',
  shareLinkFailed: 'مش قادر أعمل لينك للتصميم ده — جرّب تصدير ملف المشروع.',
  shareImage: 'صورة جاهزة', shareSendPng: 'مشاركة صورة PNG',
  shareImageHint: 'لو عايز تبعت التصميم كصورة مسطّحة بدل لينك.',
  shareOpened: 'التصميم اتفتح من لينك المشاركة',
  shareLinkBad: 'لينك المشاركة تالف أو ناقص — مفتحتش أي حاجة'
});
Object.assign(dict.en, {
  gifExported: 'GIF exported', mp4Exported: 'MP4 exported', audioSet: 'Audio added to the timeline', fxAllFrames: 'The effect was applied to every frame', audioEmptyRange: 'That trim is empty — the end must come after the start', mp4NeedsNetwork: 'The MP4 engine needs internet once (33 MB)',
  share: 'Share', shareLink: 'Share link', shareMakeLink: 'Create link', shareCopyLink: 'Copy link',
  shareWorking: 'Preparing…', shareCopied: 'Copied ✓', shareCopyManual: 'Select and copy',
  shareLinkHint: 'The link carries the whole design inside it — whoever opens it gets a full copy, with no account and no server.',
  shareLinkLimit: 'Honest limit: a link is just a URL, so designs with lots of images make long links that some apps truncate. Use a project file export for those.',
  shareLinkSize: 'Link is {n} characters — fine.',
  shareLinkTooLong: 'Link is {n} characters, over {max}, so chat or email may cut it. Use a project file instead.',
  shareLinkFailed: 'Could not build a link for this design — try exporting the project file.',
  shareImage: 'Flat image', shareSendPng: 'Share a PNG',
  shareImageHint: 'When a flat image is easier to send than a link.',
  shareOpened: 'Design opened from a share link',
  shareLinkBad: 'That share link is corrupt or incomplete — nothing was opened'
});

Object.assign(dict.ar, { stepLog: 'سجل الخطوات', noSteps: 'مفيش خطوات مسجّلة لسه' });
Object.assign(dict.en, { stepLog: 'Step log', noSteps: 'No steps recorded yet' });

Object.assign(dict.ar, { frameApplied: 'الإطار اتطبّق', frameDuplicated: 'الإطار اتكرر', frameDeleted: 'الإطار اتحذف', frameSaved: 'حالة الإطار اتحفظت', needTwoFrames: 'محتاج إطارين على الأقل للتشغيل', lastFrame: 'مش ممكن تحذف آخر إطار' });
Object.assign(dict.en, { frameApplied: 'Frame applied', frameDuplicated: 'Frame duplicated', frameDeleted: 'Frame deleted', frameSaved: 'Frame state saved', needTwoFrames: 'You need at least two frames to play', lastFrame: 'The last frame cannot be deleted' });

Object.assign(dict.ar, { framesTweened: 'اتعمل ٤ إطارات انتقال بين الإطارين' });
Object.assign(dict.en, { framesTweened: '4 in-between frames created' });

Object.assign(dict.ar, { needOneProp: 'خلّي خاصية واحدة على الأقل شغّالة في الانتقال', framesTweened: 'إطارات الانتقال اتعملت' });
Object.assign(dict.en, { needOneProp: 'Keep at least one property animating', framesTweened: 'In-between frames created' });

Object.assign(dict.ar, { frameMoved: 'الإطار اتحرك في الترتيب', frameEdge: 'الإطار على الطرف — مفيش مكان يتحرك فيه', shortcuts: 'الاختصارات', shortcutsHint: 'دي الاختصارات اللي شغالة فعلًا في البرنامج.' });
Object.assign(dict.en, { frameMoved: 'Frame moved', frameEdge: 'The frame is already at the edge', shortcuts: 'Keyboard shortcuts', shortcutsHint: 'These are the shortcuts that actually work in the app.' });

Object.assign(dict.ar, { videoExported: 'الفيديو اتصدّر (WebM)', noVideoSupport: 'المتصفح ده مش بيدعم تسجيل الفيديو' });
Object.assign(dict.en, { videoExported: 'Video exported (WebM)', noVideoSupport: 'This browser cannot record video' });

Object.assign(dict.ar, { videoHint: 'الزرار جوه شريط الخط الزمني — تحت', allCommands: 'كل الأوامر' });
Object.assign(dict.en, { videoHint: 'The button lives in the timeline bar, below', allCommands: 'All commands' });

Object.assign(dict.ar, { exportSize: 'مقاس التصدير', exportPixels: 'البكسلات الناتجة', exportTransparent: 'خلفية شفافة (PNG)', exportTransparentHint: 'بيتطبّق على PNG بس — JPEG ملهوش شفافية، وPDF دايمًا بخلفية.' });
Object.assign(dict.en, { exportSize: 'Export size', exportPixels: 'Output pixels', exportTransparent: 'Transparent background (PNG)', exportTransparentHint: 'PNG only — JPEG has no transparency, and PDF always keeps a background.' });

Object.assign(dict.ar, { frameRenamed: 'اسم الإطار اتغيّر', emptyName: 'اكتب اسم للإطار' });
Object.assign(dict.en, { frameRenamed: 'Frame renamed', emptyName: 'Type a frame name' });
Object.assign(dict.ar, { saveQueued: 'مفيش اتصال — الحفظ في الطابور وهيتم لما النت يرجع', saveQueuedFlushed: 'اتحفظ اللي كان في الطابور ✓' });
Object.assign(dict.en, { saveQueued: 'No connection — the save is queued and will go through when you are back online', saveQueuedFlushed: 'The queued save went through ✓' });

Object.assign(dict.ar, { smartLayerBg: 'الخلفية', smartLayerElement: 'عنصر', smartLayersDone: 'الطبقات اتكشفت واتحوّلت — تقريبية ومعلّمة' });
Object.assign(dict.en, { smartLayerBg: 'Background', smartLayerElement: 'Element', smartLayersDone: 'Layers detected and converted — approximate, and marked' });

Object.assign(dict.ar, {
  smartLayout: 'تخطيط ذكي', slRow: 'صف', slColumn: 'عمود', slGrid: 'شبكة', slDistribute: 'توزيع متساوي',
  slGap: 'المسافة بين العناصر', slPadding: 'الهامش من الحواف', slColumns: 'عدد الأعمدة', slColumnsAuto: '٠ = حسب العرض',
  slApply: 'رتّب التحديد', slClear: 'شيل التخطيط',
  slSelectedCount: 'مختار {n} طبقة — الترتيب من اليمين لليسار ومن فوق لتحت',
  slNeedTwo: 'اختار طبقتين على الأقل (Shift + ضغطة على الطبقة)',
  slDone: 'اتظبطت {n} طبقة في تخطيط واحد — تراجع واحد بيرجّعها',
  slOverflow: 'التخطيط طالع بره اللوحة: {x}px عرض و{y}px طول — قلّل المسافة أو الهامش',
  slCleared: 'التخطيط اتشال — الطبقات في مكانها الحالي',
  slNoLayout: 'مفيش تخطيط محفوظ على المستند ده'
});
Object.assign(dict.en, {
  smartLayout: 'Smart layout', slRow: 'Row', slColumn: 'Column', slGrid: 'Grid', slDistribute: 'Equal gaps',
  slGap: 'Gap', slPadding: 'Padding', slColumns: 'Columns', slColumnsAuto: '0 = fit width',
  slApply: 'Arrange selection', slClear: 'Clear layout',
  slSelectedCount: '{n} layers selected — right-to-left, top to bottom',
  slNeedTwo: 'Select at least two layers (Shift + click a layer)',
  slDone: '{n} layers arranged in one layout — one undo restores them',
  slOverflow: 'The layout runs off the artboard: {x}px across, {y}px down — lower the gap or padding',
  slCleared: 'Layout cleared — layers stay where they are',
  slNoLayout: 'This document has no saved layout'
});
Object.assign(dict.ar, { brushHead: 'رأس الفرشاة' });
Object.assign(dict.en, { brushHead: 'Brush head' });
Object.assign(dict.ar, {
  userGuide: 'دليل المستخدم', guideSearch: 'دوّر على حاجة… (مثال: فرشاة، تصدير، نص)',
  guideAll: 'كل الأقسام', guideOpen: 'افتح اللوحة', guideUse: 'اختار الأداة',
  guideCount: '{n} موضوع', guideEmpty: 'مفيش موضوع بالاسم ده — جرّب كلمة تانية'
});
Object.assign(dict.en, {
  userGuide: 'User guide', guideSearch: 'Search the guide… (try: brush, export, text)',
  guideAll: 'All sections', guideOpen: 'Open panel', guideUse: 'Use tool',
  guideCount: '{n} topics', guideEmpty: 'No topic matches that — try another word'
});
Object.assign(dict.ar, {
  panelErrorTitle: 'اللوحة دي ما فتحتش',
  panelErrorBody: 'حصل خطأ وإحنا بنجهّز اللوحة — شغلك محفوظ على الجهاز زي ما هو. جرّب تفتحها تاني، أو افتح دليل المستخدم.',
  panelErrorWhich: 'اللوحة', panelErrorRetry: 'حاول تاني', panelErrorGuide: 'افتح دليل المستخدم'
});
Object.assign(dict.en, {
  panelErrorTitle: 'This panel did not open',
  panelErrorBody: 'Something went wrong while preparing the panel. Your work is saved on this device. Try again, or open the user guide.',
  panelErrorWhich: 'Panel', panelErrorRetry: 'Try again', panelErrorGuide: 'Open the user guide'
});
Object.assign(dict.ar, {
  slScaled: 'اتظبطت {n} طبقة — واتصغّرت لـ{p}% عشان تدخل كلها جوه اللوحة',
  slStillOver: 'مش داخل حتى بعد اللف: {x}px زيادة عرض و{y}px زيادة طول — قلّل المسافة أو الهامش أو العدد'
});
Object.assign(dict.en, {
  slScaled: '{n} layers arranged — scaled to {p}% so everything fits the artboard',
  slStillOver: 'Still does not fit after wrapping: {x}px too wide and {y}px too tall — lower the gap, padding or count'
});
Object.assign(dict.ar, { a11yAudit: 'تدقيق الوصول' });
Object.assign(dict.en, { a11yAudit: 'Accessibility audit' });
Object.assign(dict.ar, { fileUpgraded: 'الملف ده من إصدار أقدم واترقّى — الرسم زي ما هو' });
Object.assign(dict.en, { fileUpgraded: 'This file came from an older version and was upgraded — the artwork is unchanged' });
Object.assign(dict.ar, { fileFromNewer: 'الملف ده اتعمل بإصدار أحدث من البرنامج — اتفتح زي ما هو، بس أي حقل جديد فيه مش معروف هنا' });
Object.assign(dict.en, { fileFromNewer: 'This file was made by a newer version — it opened as it is, but any new field in it is not known here' });
Object.assign(dict.ar, {
  onState: 'مفعّل', offState: 'مقفول',
  scaleContentOnHint: 'المحتوى هيتحجّم مع المقاس. مقاسات الأصل بتتحفظ مع المشروع (ومع كل خطوة تراجع)، فلو رجعت لمقاس الأصل بترجع بالبكسل — حتى بعد إعادة فتح المشروع.',
  scaleContentOffHint: 'المحتوى هيفضل بمقاسه الحالي، والكانفس بس هو اللي هيكبر أو يصغر.'
});
Object.assign(dict.en, {
  onState: 'on', offState: 'off',
  scaleContentOnHint: 'The content scales with the canvas. The original sizes are saved with the project and with every undo step, so returning to the original size restores it pixel-for-pixel — even after reopening the project.',
  scaleContentOffHint: 'The content keeps its current size; only the canvas grows or shrinks.'
});
Object.assign(dict.ar, { clearFilter: 'شيل الفلتر' });
Object.assign(dict.en, { clearFilter: 'Clear the filter' });
Object.assign(dict.ar, { propWidth: 'العرض', propHeight: 'الارتفاع', propX: 'الموضع الأفقي', propY: 'الموضع الرأسي', propRotation: 'الدوران' });
Object.assign(dict.en, { propWidth: 'Width', propHeight: 'Height', propX: 'Horizontal position', propY: 'Vertical position', propRotation: 'Rotation' });
Object.assign(dict.ar, { promptShort: 'برومبت', pluginsShort: 'إضافات' });
Object.assign(dict.en, { promptShort: 'Prompt', pluginsShort: 'Plugins' });
Object.assign(dict.ar, { docCenter: 'مركز التوثيق', guideForUser: 'دليل المستخدم', guideForDev: 'دليل المطوّر' });
Object.assign(dict.en, { docCenter: 'Documentation centre', guideForUser: 'User guide', guideForDev: 'Developer guide' });
Object.assign(dict.ar, {
  bgModelTitle: 'إزالة الخلفية بموديل (محلي)',
  bgModelNote: 'بيشتغل على جهازك — مفيش سيرفر ومفيش مفتاح. أول مرة بس بيحمّل الموديل (~٤٫٦MB) وبيتخزن على الجهاز بعد كده. الحواف الرفيعة (شعر/هدب) محتاجة تنعيم يدوي بعد الإزالة.',
  bgModelRun: 'شيل الخلفية بالموديل',
  bgModelLoading: 'بيجهّز الموديل… (أول مرة بس)',
  bgModelRunning: 'بيشتغل على الصورة…',
  bgModelDone: 'الخلفية اتشالت بالموديل',
  bgModelFail: 'الموديل مشتغلش',
  bgModelUnsupported: 'المتصفح ده مش بيدعم WebAssembly، فالموديل مش هيشتغل. استخدم «امسح من الحواف» بدله.',
  bgModelNoImage: 'الطبقة المفتوحة مش صورة، أو مقاسها مش معروف.'
});
Object.assign(dict.en, {
  bgModelTitle: 'Background removal with a model (on device)',
  bgModelNote: 'Runs on your device — no server, no key. The first run downloads the model (~4.6 MB) and keeps it. Fine edges (hair, lashes) need a manual softening pass afterwards.',
  bgModelRun: 'Remove background (model)',
  bgModelLoading: 'Preparing the model… (first run only)',
  bgModelRunning: 'Working on the image…',
  bgModelDone: 'Background removed',
  bgModelFail: 'The model did not run',
  bgModelUnsupported: 'This browser has no WebAssembly, so the model cannot run. Use "Remove from edges" instead.',
  bgModelNoImage: 'The open layer is not an image, or its size is unknown.'
});
Object.assign(dict.ar, { reviewTitle: 'مراجعة الاقتراحات', reviewMenu: 'مراجعة الاقتراحات' });
Object.assign(dict.en, { reviewTitle: 'Review proposals', reviewMenu: 'Review proposals' });
Object.assign(dict.ar, { approvalsTitle: 'الموافقات', approvalsMenu: 'الموافقات وسجل القرارات' });
Object.assign(dict.en, { approvalsTitle: 'Approvals', approvalsMenu: 'Approvals and decisions' });
Object.assign(dict.ar, { orchestratorTitle: 'منسّق الخطوات', orchestratorMenu: 'منسّق الخطوات (وكلاء AI)' });
Object.assign(dict.en, { orchestratorTitle: 'Step orchestrator', orchestratorMenu: 'Step orchestrator (AI agents)' });
Object.assign(dict.ar, { aiPermissionsTitle: 'صلاحيات الـAI', aiPermissionsMenu: 'صلاحيات الـAI' });
Object.assign(dict.en, { aiPermissionsTitle: 'AI permissions', aiPermissionsMenu: 'AI permissions' });
Object.assign(dict.ar, { compareMenu: 'مقارنة قبل/بعد' });
Object.assign(dict.en, { compareMenu: 'Before / after' });
Object.assign(dict.ar, {
  usageMode: 'وضع الاستخدام',
  modeBeginner: 'مبتدئ',
  modeExpert: 'محترف',
  modeBeginnerHint: 'الأدوات الأساسية بس، واللوحات المتقدمة والقوائم الطويلة مخفية. مفيش حاجة اتشالت — بدّل لـ«محترف» في أي وقت.',
  modeExpertHint: 'كل الأدوات واللوحات ظاهرة.',
  modeIsBeginner: 'وضع المبتدئ: الأساسيات بس',
  modeIsExpert: 'وضع المحترف: كل حاجة ظاهرة'
});
Object.assign(dict.en, {
  usageMode: 'Usage mode',
  modeBeginner: 'Beginner',
  modeExpert: 'Expert',
  modeBeginnerHint: 'Only the essentials; advanced panels and long menus are hidden. Nothing is removed — switch to Expert any time.',
  modeExpertHint: 'Every tool and panel is shown.',
  modeIsBeginner: 'Beginner mode: the essentials',
  modeIsExpert: 'Expert mode: everything is shown'
});
Object.assign(dict.ar, { themeMenu: 'ثيمات الواجهة' });
Object.assign(dict.en, { themeMenu: 'Editor themes' });
Object.assign(dict.ar, { chartMenu: 'رسوم وجداول' });
Object.assign(dict.en, { chartMenu: 'Charts and tables' });
Object.assign(dict.ar, { consistencyMenu: 'تدقيق الاتساق' });
Object.assign(dict.en, { consistencyMenu: 'Consistency audit' });

Object.assign(dict.ar, {
  issueMenu: 'الإبلاغ عن مشكلة',
  panelErrorReport: 'بلّغ عن المشكلة'
});
Object.assign(dict.en, {
  issueMenu: 'Report an issue',
  panelErrorReport: 'Report this'
});

Object.assign(dict.ar, { localEditMenu: 'تعديل جزء من الصورة' });
Object.assign(dict.en, { localEditMenu: 'Edit a part of the picture' });

Object.assign(dict.ar, { colorManageMenu: 'إدارة الألوان (ICC)' });
Object.assign(dict.en, { colorManageMenu: 'Colour management (ICC)' });

// Français (req. 144): the interface core. What is not here falls back to English on purpose — the
// language panel counts the gap and shows it, so a partial language is never passed off as complete.
Object.assign(dict.fr = {}, {
  appName: 'Pixexls',
  menu: 'Menu',
  undo: 'Annuler',
  redo: 'Rétablir',
  close: 'Fermer',
  saved: 'Enregistré',
  saving: 'Enregistrement…',
  saveError: 'Échec de l’enregistrement',
  savedHint: 'État de l’enregistrement',
  tools: 'Outils',
  move: 'Déplacer',
  brush: 'Pinceau',
  eraser: 'Gomme',
  selectRect: 'Sélection rectangulaire',
  lasso: 'Lasso',
  text: 'Texte',
  shape: 'Formes',
  eyedropper: 'Pipette',
  hand: 'Main',
  size: 'Taille',
  hardness: 'Dureté',
  opacity: 'Opacité',
  color: 'Couleur',
  fill: 'Remplissage',
  stroke: 'Contour',
  strokeWidth: 'Épaisseur du contour',
  font: 'Police',
  fontSize: 'Taille du texte',
  align: 'Alignement',
  direction: 'Sens du texte',
  left: 'Gauche',
  center: 'Centre',
  right: 'Droite',
  rtl: 'Arabe (RTL)',
  ltr: 'Latin (LTR)',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Ligne',
  layers: 'Calques',
  addLayer: 'Ajouter un calque',
  deleteLayer: 'Supprimer',
  duplicateLayer: 'Dupliquer',
  adjustments: 'Réglages',
  transform: 'Transformation',
  document: 'Document',
  projects: 'Projets',
  about: 'À propos',
  status: 'État des fonctions',
  plugins: 'Extensions',
  promptBuilder: 'Générateur de prompt',
  scene3d: '3D',
  aiAssistant: 'Assistant IA',
  settingsIO: 'Transférer les réglages',
  assistantChat: 'Assistant',
  brightness: 'Luminosité',
  contrast: 'Contraste',
  saturation: 'Saturation',
  hue: 'Teinte',
  levels: 'Niveaux',
  curves: 'Courbes',
  reset: 'Réinitialiser',
  apply: 'Appliquer',
  blackPoint: 'Noir',
  whitePoint: 'Blanc',
  gamma: 'Gamma',
  outputBlack: 'Noir de sortie',
  outputWhite: 'Blanc de sortie',
  newDoc: 'Nouveau document',
  width: 'Largeur',
  height: 'Hauteur',
  background: 'Fond',
  transparent: 'Transparent',
  solidColor: 'Couleur',
  preset: 'Format prédéfini',
  custom: 'Format personnalisé',
  create: 'Créer',
  cancel: 'Annuler',
  save: 'Enregistrer',
  open: 'Ouvrir',
  delete: 'Supprimer',
  rename: 'Renommer',
  exportPng: 'Exporter en PNG',
  exportJpg: 'Exporter en JPG',
  importImage: 'Importer une image',
  zoomIn: 'Zoom avant',
  zoomOut: 'Zoom arrière',
  zoomFit: 'Ajuster',
  selectAll: 'Tout sélectionner',
  deselect: 'Désélectionner',
  toolOptions: 'Options de l’outil',
  locked: 'Verrouillé',
  visible: 'Visible',
  blendMode: 'Mode de fusion',
  normal: 'Normal',
  multiply: 'Produit',
  screen: 'Écran',
  overlay: 'Incrustation',
  darken: 'Obscurcir',
  lighten: 'Éclaircir',
  colorDodge: 'Densité −',
  colorBurn: 'Densité +',
  hardLight: 'Lumière dure',
  softLight: 'Lumière douce',
  difference: 'Différence',
  exclusion: 'Exclusion',
  noLayer: 'Aucun calque sélectionné',
  lockedLayer: 'Calque verrouillé',
  projectSaved: 'Projet enregistré',
  projectLoaded: 'Projet ouvert',
  exported: 'Exporté',
  imported: 'Image ajoutée',
  undoDone: 'Annulé',
  redoDone: 'Rétabli',
  nothingToUndo: 'Rien à annuler',
  nothingToRedo: 'Rien à rétablir',
  emptyProjects: 'Aucun projet enregistré',
  confirmDeleteProject: 'Supprimer ce projet ?',
  confirmNewDoc: 'Ouvrir un nouveau document et fermer celui-ci ?',
  autosave: 'Enregistrement auto',
  lastSaved: 'Dernier enregistrement',
  layerType: 'Type',
  noSelection: 'Aucune sélection',
  scale: 'Échelle',
  rotation: 'Rotation',
  resetTransform: 'Réinitialiser la transformation',
  notYet: 'Pas encore — non construit',
  features: 'Fonctions',
  implemented: 'Fonctionne',
  tested: 'Testé',
  partial: 'Partiel',
  notStarted: 'Pas encore',
  layersCount: 'calques',
  exportJpegQuality: 'Qualité JPG',
  fileName: 'Nom du fichier',
  addRaster: 'Calque de peinture',
  addText: 'Calque de texte',
  addShape: 'Calque de forme',
  addImage: 'Calque d’image',
  up: 'Monter',
  down: 'Descendre',
  loadFailed: 'Échec de l’ouverture',
  saveFailed: 'Échec de l’enregistrement',
  raster: 'Peinture',
  image: 'Image',
  filters: 'Filtres',
  mask: 'Masque',
  blur: 'Flou',
  sharpen: 'Netteté',
  glow: 'Lueur',
  noise: 'Grain',
  vignette: 'Vignettage',
  bgRemove: 'Supprimer le fond',
  tolerance: 'Tolérance de couleur',
  feather: 'Adoucissement des bords',
  export: 'Exporter',
  share: 'Partager',
  themeMenu: 'Thèmes de l’interface',
  chartMenu: 'Graphiques et tableaux',
  compareMenu: 'Avant / après',
  consistencyMenu: 'Audit de cohérence',
  issueMenu: 'Signaler un problème',
  localEditMenu: 'Modifier une partie de l’image',
  colorManageMenu: 'Gestion des couleurs (ICC)',
  usageMode: 'Mode d’utilisation',
  modeBeginner: 'Débutant',
  modeExpert: 'Expert'
});

Object.assign(dict.ar, { languageMenu: 'لغة الواجهة' });
Object.assign(dict.en, { languageMenu: 'Interface language' });
Object.assign(dict.fr, { languageMenu: 'Langue de l’interface' });

Object.assign(dict.ar, { colourAnalysisMenu: 'تحليل الألوان والإضاءة', improvementsMenu: 'اقتراحات ومراجعة', referenceMenu: 'تحليل المرجع', tokensMenu: 'توكنز التصميم', responsiveMenu: 'التصميم المتجاوب', enginesMenu: 'محركات التصميم', projectSafetyMenu: 'سلامة المشروع', assetSearchMenu: 'بحث الأصول', patternsMenu: 'مكتبة الأنماط', decisionsMenu: 'سجل القرارات', knowledgeMenu: 'نسخ المعرفة', securityMenu: 'الأمان في المتصفح', adrMenu: 'سجل القرارات الهندسية', perfMenu: 'ميزانيات الأداء', apiContractMenu: 'عقود الواجهات البرمجية', docsHubMenu: 'مركز المساعدة والتوثيق', resourcesMenu: 'سجل الأصول', dependenciesMenu: 'خريطة الاعتماد', workspacesMenu: 'مساحات العمل', referenceSetsMenu: 'مجموعات المراجع', knowledgeIndexMenu: 'فهرس معرفة المشروع', knowledgeUpdatesMenu: 'تحديثات قاعدة المعرفة', ossComplianceMenu: 'التزام المصادر المفتوحة' });
Object.assign(dict.en, { colourAnalysisMenu: 'Colour and lighting', improvementsMenu: 'Suggestions and review', referenceMenu: 'Reference analysis', tokensMenu: 'Design tokens', responsiveMenu: 'Responsive design', enginesMenu: 'Design engines', projectSafetyMenu: 'Project safety', assetSearchMenu: 'Asset search', patternsMenu: 'Pattern library', decisionsMenu: 'Decision history', knowledgeMenu: 'Knowledge versions', securityMenu: 'Browser security', adrMenu: 'Architecture decisions', perfMenu: 'Performance budgets', apiContractMenu: 'API contracts', docsHubMenu: 'Help center and docs', resourcesMenu: 'Resource registry', dependenciesMenu: 'Dependency map', workspacesMenu: 'Workspace profiles', referenceSetsMenu: 'Reference collections', knowledgeIndexMenu: 'Project knowledge index', knowledgeUpdatesMenu: 'Knowledge base updates', ossComplianceMenu: 'Open-source compliance' });
Object.assign(dict.fr, { colourAnalysisMenu: 'Couleurs et lumière', improvementsMenu: 'Suggestions et revue', referenceMenu: 'Analyse de référence', tokensMenu: 'Jetons de design', responsiveMenu: 'Design responsive', enginesMenu: 'Moteurs de design', projectSafetyMenu: 'Sécurité du projet', assetSearchMenu: 'Recherche d’assets', patternsMenu: 'Bibliothèque de motifs', decisionsMenu: 'Historique des décisions', knowledgeMenu: 'Versions des connaissances', securityMenu: 'Sécurité du navigateur', adrMenu: 'Décisions d’architecture', perfMenu: 'Budgets de performance', apiContractMenu: 'Contrats d’API', docsHubMenu: 'Centre d’aide et documentation', resourcesMenu: 'Registre des ressources', dependenciesMenu: 'Carte des dépendances', workspacesMenu: 'Espaces de travail', referenceSetsMenu: 'Collections de références', knowledgeIndexMenu: 'Index des connaissances', knowledgeUpdatesMenu: 'Mises à jour des connaissances', ossComplianceMenu: 'Conformité open source' });
