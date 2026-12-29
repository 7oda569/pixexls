// Text styles without a browser: localStorage is stubbed.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
const { readStyles, saveStyle, removeStyle, clearStyles, setStyles, styleFromLayer, stylePatch, MAX_STYLES } = await import('../js/engines/text-styles.js');

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const layer = {
  id: 'l1', type: 'text', name: 'عنوان', text: 'مرحبا',
  font: 'Cairo', size: 96, color: '#e8b464', align: 'right', direction: 'rtl',
  lineHeight: 1.4, letterSpacing: 2, verticalAlign: 'top', x: 10, y: 20, w: 300, h: 100
};
const style = styleFromLayer(layer);
check('الستايل بياخد التايبوجرافي بس', style.font === 'Cairo' && style.size === 96 && !('x' in style) && !('text' in style),
  Object.keys(style).join(','));
check('مفيش محتوى ولا مكان في الستايل', !('name' in style) && !('w' in style));

clearStyles();
check('البداية فاضية', readStyles().length === 0);
check('الحفظ بيرفض اسم فاضي', saveStyle('  ', layer).reason === 'noName');
check('الحفظ بيرفض طبقة مفيهاش خصائص', saveStyle('x', {}).reason === 'emptyStyle');

const saved = saveStyle('عنوان رئيسي', layer);
check('الحفظ شغال', saved.ok && readStyles().length === 1, JSON.stringify(readStyles().map((s) => s.name)));
check('نفس الاسم بيستبدل مش بيكرر', saveStyle('عنوان رئيسي', { ...layer, size: 120 }).replaced === true && readStyles().length === 1);
check('القيمة الجديدة هي اللي محفوظة', readStyles()[0].style.size === 120, String(readStyles()[0].style.size));

for (let i = 0; i < MAX_STYLES + 5; i += 1) saveStyle(`ستايل ${i}`, layer);
check('الحد الأقصى محترم', readStyles().length === MAX_STYLES, String(readStyles().length));

const named = readStyles().find((x) => x.name === 'ستايل 3') || readStyles()[0];
const patch = stylePatch(named.style);
check('الباتش فيه الحقول الصح', patch.font === 'Cairo' && patch.align === 'right' && patch.size === 96 && patch.direction === 'rtl', JSON.stringify(patch));
check('الباتش بيقص الأرقام خارج المدى', stylePatch({ size: 9999, lineHeight: 99, letterSpacing: -999 }).size === 400
  && stylePatch({ size: 9999, lineHeight: 99, letterSpacing: -999 }).lineHeight === 3
  && stylePatch({ size: 9999, lineHeight: 99, letterSpacing: -999 }).letterSpacing === -20);
check('الباتش مش بياخد حقول غريبة', stylePatch({ font: 'Cairo', evil: 'x' }).evil === undefined);

const first = readStyles()[0].id;
check('الحذف شغال', removeStyle(first).ok && !readStyles().some((s) => s.id === first));
check('حذف ستايل مش موجود بيرجع سبب', removeStyle('nope').reason === 'notFound');
const cleared = clearStyles();
check('المسح الكامل', cleared.removed === MAX_STYLES - 1 && readStyles().length === 0, `${cleared.removed} ستايل (بعد ما واحد اتحذف)`);

// setStyles is the settings-import path
clearStyles();
check('استيراد ستايلات بيسقط الغلط', setStyles([{ name: 'أ', style: { size: 10 } }, { nope: 1 }, null, { name: 'ب', style: {} }]) === 2,
  String(readStyles().length));
const manyStyles = Array.from({ length: MAX_STYLES + 5 }, (_, i) => ({ name: `s${i}`, style: { size: 10 + i } }));
check('والاستيراد بيحترم الحد', setStyles(manyStyles) === MAX_STYLES, String(readStyles().length));
check('استيراد مش array بيمسح', setStyles('x') === 0 && readStyles().length === 0);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
