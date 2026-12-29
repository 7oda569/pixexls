// The user's own palette, without a browser: localStorage is stubbed.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
const { readPalette, addSwatch, removeSwatch, clearPalette, setPalette, designColors, readRecent, pushRecent, clearRecent, MAX_SWATCHES, MAX_RECENT } = await import('../js/engines/palette.js');

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

clearPalette();
check('القايمة فاضية في الأول', readPalette().length === 0);

check('إضافة لون صح', addSwatch('#E0417A').ok && readPalette()[0] === '#e0417a');
check('اللون بيتخزن lowercase', readPalette()[0] === '#e0417a', readPalette()[0]);
check('نفس اللون مابيتكررش', addSwatch('#e0417a').reason === 'alreadyThere', addSwatch('#e0417a').reason);
check('لون مش hex مرفوض', addSwatch('red').reason === 'badColor');
check('أحدث لون بيطلع الأول', addSwatch('#112233').ok && readPalette()[0] === '#112233', readPalette().join(','));

for (let i = 0; i < MAX_SWATCHES + 4; i += 1) addSwatch(`#${((0x100000 + i * 0x1111) & 0xffffff).toString(16).padStart(6, '0')}`);
check('الحد الأقصى محترم', readPalette().length === MAX_SWATCHES, String(readPalette().length));
check('لما يتملى بيرفض برسالة', addSwatch('#abcdef').reason === 'full', addSwatch('#abcdef').reason);

const first = readPalette()[0];
check('الحذف شغال', removeSwatch(first).ok && !readPalette().includes(first), `${first} اتشال`);
check('حذف لون مش موجود بيرجع سبب', removeSwatch('#000001').reason === 'notFound');

clearPalette();
const doc = {
  background: 'solid', backgroundColor: '#ffffff',
  layers: [
    { type: 'shape', fill: '#e0417a', visible: true },
    { type: 'shape', fill: '#e0417a', visible: true },
    { type: 'text', color: '#112233', visible: true },
    { type: 'shape', fill: '#999999', visible: false },
    { type: 'raster' }
  ]
};
const colors = designColors(doc, 12);
check('ألوان التصميم مرتبة بالتكرار', colors[0].hex === '#e0417a' && colors[0].count === 2, JSON.stringify(colors));
check('الطبقة المخفية مش داخلة', !colors.some((c) => c.hex === '#999999'), colors.map((c) => c.hex).join(','));
check('لون الخلفية داخل', colors.some((c) => c.hex === '#ffffff'), colors.map((c) => c.hex).join(','));
check('مفيش تكرار في النتيجة', new Set(colors.map((c) => c.hex)).size === colors.length, String(colors.length));

// setPalette is what a settings file / settings link uses
const kept = setPalette(['#AABBCC', '#aabbcc', 'nope', '#112233', 42]);
check('استيراد عينات بيطبع وبيشيل التكرار والغلط', kept === 2 && readPalette().join(',') === '#aabbcc,#112233', `${kept} · ${readPalette().join(',')}`);
const many = Array.from({ length: MAX_SWATCHES + 10 }, (_, i) => `#${((0x200000 + i * 0x1234) & 0xffffff).toString(16).padStart(6, '0')}`);
check('والاستيراد بيحترم الحد', setPalette(many) === MAX_SWATCHES, String(readPalette().length));
check('استيراد قايمة مش array بيمسح', setPalette('x') === 0 && readPalette().length === 0, String(readPalette().length));

// recent colours: history, not a decision — newest first, no duplicates, capped
clearRecent();
check('آخر الألوان فاضية في الأول', readRecent().length === 0);
pushRecent('#E0417A');
pushRecent('#112233');
check('أحدث لون أول واحد', readRecent()[0] === '#112233', readRecent().join(','));
pushRecent('#e0417a');
check('اللون المستخدم تاني بيطلع الأول ومش بيتكرر', readRecent().join(',') === '#e0417a,#112233', readRecent().join(','));
for (let i = 0; i < MAX_RECENT + 6; i += 1) pushRecent(`#${((0x300000 + i * 0x2711) & 0xffffff).toString(16).padStart(6, '0')}`);
check('آخر الألوان بتحترم الحد', readRecent().length === MAX_RECENT, String(readRecent().length));
check('لون مش صالح مش بيتسجل', (() => { const before = readRecent().join(','); pushRecent('nope'); return readRecent().join(',') === before; })());
check('مسح آخر الألوان', clearRecent().length === 0 && readRecent().length === 0);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
