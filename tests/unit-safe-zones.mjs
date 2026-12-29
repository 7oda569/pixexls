// Safe zones without a browser.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
const { ZONE_PRESETS, sanitizeZone, readZone, saveZone, zoneBands, zoneShare, layersInBands } = await import('../js/engines/safe-zones.js');

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const doc = { width: 1080, height: 1920 };

check('فيه ٥ اختيارات (منهم «بدون»)', ZONE_PRESETS.length === 5 && ZONE_PRESETS[0].id === 'none');
check('«بدون» بترجع null', sanitizeZone({ id: 'none' }) === null);
check('الأرقام بتتقص في المدى', (() => { const z = sanitizeZone({ id: 'x', top: -50, bottom: 99999, side: 5000 }); return z.top === 0 && z.bottom === 2000 && z.side === 1000; })());
check('الاسم الطويل بيتقص', sanitizeZone({ id: 'x', name: 'ا'.repeat(80) }).name.length === 40);

const story = { id: 'story', name: 'ستوري', top: 250, bottom: 340, side: 0 };
const bands = zoneBands(story, doc);
check('الستوري بيدي شريطين', bands.length === 2 && bands[0].id === 'top' && bands[1].id === 'bottom', JSON.stringify(bands.map((b) => b.id)));
check('الشريط العلوي بارتفاعه بالحرف', bands[0].y === 0 && bands[0].h === 250, JSON.stringify(bands[0]));
check('الشريط السفلي ملزوق في الآخر', bands[1].y === 1920 - 340 && bands[1].h === 340, JSON.stringify(bands[1]));

const tiktok = zoneBands({ id: 'tiktok', top: 120, bottom: 480, side: 60 }, doc);
check('تيك توك بيضيف الحافتين', tiktok.length === 4 && tiktok.some((b) => b.id === 'left') && tiktok.some((b) => b.id === 'right'), String(tiktok.length));
check('الحافة مش بتعدي تلت اللوحة', zoneBands({ id: 'x', side: 900 }, doc).find((b) => b.id === 'left').w === 360, String(zoneBands({ id: 'x', side: 900 }, doc).find((b) => b.id === 'left').w));

check('شريط أطول من اللوحة بيتقص', zoneBands({ id: 'x', top: 5000 }, { width: 100, height: 200 })[0].h === 200);
check('بدون مناطق = صفر شرائط', zoneBands(null, doc).length === 0 && zoneBands({ id: 'none' }, doc).length === 0);

const share = zoneShare(story, doc);
check('نسبة التغطية محسوبة صح', Math.abs(share - (250 + 340) / 1920) < 0.001, `${(share * 100).toFixed(1)}%`);
check('نسبة التغطية مش بتعدي ١', zoneShare({ id: 'x', top: 2000, bottom: 2000 }, doc) <= 1);

saveZone(story);
check('الحفظ والقراءة', readZone() && readZone().top === 250 && readZone().bottom === 340, JSON.stringify(readZone()));
saveZone(null);
check('الحفظ بـnull بيمسح', readZone() === null);

// which layers would ship under the platform UI
const d2 = { width: 1080, height: 1920, layers: [
  { id: 'a', name: 'عنوان', x: 100, y: 100, w: 400, h: 100, visible: true },     // inside the top band
  { id: 'b', name: 'نص', x: 100, y: 900, w: 400, h: 100, visible: true },        // safe
  { id: 'c', name: 'مخفي', x: 100, y: 100, w: 400, h: 100, visible: false },     // hidden: ignored
  { id: 'd', name: 'تحت', x: 100, y: 1700, w: 400, h: 100, visible: true }       // inside the bottom band
] };
const hits = layersInBands(d2, story);
check('بيمسك اللي تحت الشريط العلوي والسفلي', hits.length === 2 && hits.map((h) => h.name).join(',') === 'عنوان,تحت', hits.map((h) => h.name).join(','));
check('الطبقة المخفية مش داخلة', !hits.some((h) => h.name === 'مخفي'));
check('الخلفية اللي بتغطي اللوحة مش داخلة', layersInBands({ width: 1080, height: 1920, layers: [
  { id: 'bg', name: 'Background', x: 0, y: 0, w: 1080, h: 1920, visible: true }
] }, story).length === 0);
check('ونسبة التغطية محسوبة', hits[0].share > 0.9 && hits[0].share <= 1, String(hits[0].share));
check('من غير مناطق مفيش تحذير', layersInBands(d2, null).length === 0);
check('طبقة في النص الآمن مش داخلة', layersInBands({ width: 1080, height: 1920, layers: [{ id: 'x', name: 'وسط', x: 100, y: 800, w: 400, h: 200, visible: true }] }, story).length === 0);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
