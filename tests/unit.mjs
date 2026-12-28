// Unit tests — pure functions, no browser. Run: node tests/unit.mjs
// These cover the logic the E2E suites can only see through the UI: document
// validation, colour normalising, path maths, text layout, the frame tween and
// the keyboard-binding registry.
import { createDocument, validateDocument, modelDoc, clampDim, normalizeColor, sanitizeEffects, sanitizeFilters, makeId, DOC_VERSION, MAX_DIM, MIN_DIM } from '../js/engines/document-engine.js';
import { specLabel, specFromEvent, matchAction, defaultBindings } from '../js/core/shortcuts.js';
import { pathToSvgD, makeNode } from '../js/engines/path-engine.js';
import { wrapLines, parseSegments } from '../js/engines/text-engine.js';
import { interpolateFrames, lerpColor, EASINGS } from '../js/engines/animation-engine.js';
import { rgbToHex, rgbToHsl, contrastRatio, colorStats, busyMap, negativeSpace, geometry, analyzeDesign } from '../js/engines/design-analysis.js';
import { diagnose, suggestFixes, previewSuggestion } from '../js/engines/design-diagnosis.js';

const results = [];
const check = (name, pass, detail = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

// ---------- document engine ----------
const doc = createDocument({ width: 4000, height: 10 });
check('createDocument بيرفع المقاس الصغير للحد الأدنى', doc.height === MIN_DIM && doc.width === 4000, `${doc.width}×${doc.height}`);
const huge = createDocument({ width: 99999, height: 99999 });
check('createDocument بيقص المقاس الكبير للحد الأقصى', huge.width === MAX_DIM && huge.height === MAX_DIM, `${huge.width}×${huge.height}`);
check('clampDim بيحترم الحد الأدنى والأقصى', clampDim(1) === MIN_DIM && clampDim(99999) === MAX_DIM && clampDim(500) === 500, `${clampDim(1)}/${clampDim(99999)}/${clampDim(500)}`);
check('المستند الجديد فيه إصدار', doc.version === DOC_VERSION, String(doc.version));
check('normalizeColor بيفهم hex قصير', normalizeColor('#abc') === '#aabbcc', normalizeColor('#abc'));
check('normalizeColor بيرجّع hex كامل زي ما هو', normalizeColor('#8b5cf6') === '#8b5cf6', normalizeColor('#8b5cf6'));
check('normalizeColor بيحوّل الاسم المجهول لأبيض', normalizeColor('transparent') === '#ffffff', normalizeColor('transparent'));
const fx = sanitizeEffects({ shadow: { blur: 999, dx: -5 } });
check('sanitizeEffects بيقص البلور ويسيب الظل', fx.shadow.blur <= 120 && fx.shadow.dx === -5, JSON.stringify(fx.shadow));
const flt = sanitizeFilters({ noise: 400, blur: -10 });
check('sanitizeFilters بيقص النسب', flt.noise === 100 && flt.blur === 0, JSON.stringify({ noise: flt.noise, blur: flt.blur }));
check('makeId بيرجّع معرفات مختلفة', makeId('t') !== makeId('t'), makeId('t'));

// validation repairs a broken document instead of throwing
const broken = JSON.parse(JSON.stringify(createDocument()));
broken.layers = [{ id: 'x', type: 'shape', x: 'NaN', opacity: 9, fill: 'nope' }];
broken.frames = [{ id: 'f', snap: { layers: 'not-an-array' } }];
let repaired = null;
let threw = false;
try { repaired = validateDocument(broken); } catch (err) { threw = true; }
check('validateDocument بيقبل مستند بطبقة مكسورة', !threw && !!repaired, threw ? 'threw' : 'ok');
check('validateDocument بيصلّح الشفافية', !!repaired && repaired.layers[0].opacity <= 1, repaired ? String(repaired.layers[0].opacity) : '');
check('validateDocument بيرفض الحجم الغلط صريح', (() => { try { validateDocument({ width: 0, height: 0 }); return false; } catch (err) { return true; } })(), 'bad size');

// modelDoc round trip: what we save is what we load
const saved = modelDoc(createDocument({ width: 640, height: 480 }));
const loaded = validateDocument(JSON.parse(JSON.stringify(saved)));
check('modelDoc → validateDocument بيرجّع نفس المقاس', loaded.width === 640 && loaded.height === 480, `${loaded.width}×${loaded.height}`);

// ---------- animation engine (pure maths) ----------
check('lerpColor في النص بين الأحمر والأزرق', lerpColor('#ff0000', '#0000ff', 0.5) === '#800080', lerpColor('#ff0000', '#0000ff', 0.5));
check('lerpColor بيرجّع null للألوان الغلط', lerpColor('red', '#00ff00', 0.5) === null, String(lerpColor('red', '#00ff00', 0.5)));
check('منحنى ease-in بيبطأ البداية', EASINGS['ease-in'](0.5) < 0.5 && EASINGS['ease-out'](0.5) > 0.5, `${EASINGS['ease-in'](0.5)}/${EASINGS['ease-out'](0.5)}`);
const a = { layers: [{ id: 'L', x: 0, y: 0, w: 10, h: 10, opacity: 1, fill: '#ff0000' }] };
const b = { layers: [{ id: 'L', x: 100, y: 0, w: 10, h: 10, opacity: 0, fill: '#0000ff' }] };
const mid = interpolateFrames(a, b, 0.5, 'linear', ['position']);
check('interpolateFrames بيحرك الموضع بس', mid.layers[0].x === 50 && mid.layers[0].opacity === 1, `x=${mid.layers[0].x} opacity=${mid.layers[0].opacity}`);
const midColor = interpolateFrames(a, b, 0.5, 'linear', ['color']);
check('interpolateFrames بيخلط اللون', midColor.layers[0].fill === '#800080' && midColor.layers[0].x === 0, midColor.layers[0].fill);
const twoA = { layers: [{ id: 'L1', x: 0 }, { id: 'L2', x: 500 }] };
const twoB = { layers: [{ id: 'L2', x: 600 }, { id: 'L1', x: 100 }] };
const reordered = interpolateFrames(twoA, twoB, 0.5, 'linear', ['position']);
check('الطبقات بتتطابق بالـid مش بالترتيب', reordered.layers[0].x === 50 && reordered.layers[1].x === 550, reordered.layers.map((l) => l.x).join(','));

// ---------- path engine ----------
const n1 = makeNode(10, 20);
const n2 = makeNode(110, 20);
check('makeNode بيرجّع نقطة بإحداثيات', n1.x === 10 && n1.y === 20 && typeof n1 === 'object', JSON.stringify({ x: n1.x, y: n1.y }));
const svg = pathToSvgD({ nodes: [n1, n2], closed: false });
check('pathToSvgD بيرسم مسار صحيح', /^M\s*10[\s,]+20/.test(svg), svg.slice(0, 30));

// ---------- text engine ----------
const segs = parseSegments({ text: 'hello world' });
check('parseSegments بيرجّع سيجمنت واحد', segs.length === 1 && segs[0].text === 'hello world', String(segs.length));
const fakeCtx = { measureText: (t) => ({ width: t.length * 10 }) };
const lines = wrapLines(fakeCtx, 'aaa bbb ccc', 70);
check('wrapLines بيلف على الكلمات', lines.length >= 2 && lines[0].includes('aaa'), JSON.stringify(lines));
const oneLine = wrapLines(fakeCtx, 'abc', 200);
check('wrapLines بيسيب السطر القصير زي ما هو', oneLine.length === 1 && oneLine[0] === 'abc', JSON.stringify(oneLine));
check('wrapLines بيحترم السطور اليدوية', wrapLines(fakeCtx, 'a\n\nb', 200).length === 3, JSON.stringify(wrapLines(fakeCtx, 'a\n\nb', 200)));

// ---------- keyboard bindings ----------
check('specLabel بيكتب الاختصار صح', specLabel({ key: 'z', meta: true, shift: true }) === 'Ctrl + Shift + Z', specLabel({ key: 'z', meta: true, shift: true }));
check('defaultBindings فيها Ctrl+K للوحة الأوامر', defaultBindings().palette.key === 'k' && defaultBindings().palette.meta === true, JSON.stringify(defaultBindings().palette));
const ev = (key, mods = {}) => ({ key, ctrlKey: !!mods.meta, shiftKey: !!mods.shift, altKey: !!mods.alt });
check('matchAction بيلاقي Ctrl+Z', matchAction(ev('z', { meta: true }), defaultBindings()) === 'undo', String(matchAction(ev('z', { meta: true }), defaultBindings())));
check('matchAction بيرفض Ctrl+Alt+Z الافتراضي', matchAction(ev('z', { meta: true, alt: true }), defaultBindings()) === null, String(matchAction(ev('z', { meta: true, alt: true }), defaultBindings())));
check('matchAction بيرفض مفتاح لوحده', matchAction(ev('Shift'), defaultBindings()) === null, String(matchAction(ev('Shift'), defaultBindings())));
check('specFromEvent بيرفض المفاتيح المعدّلة لوحدها', specFromEvent(ev('Control')) === null && specFromEvent(ev('Shift')) === null, 'modifiers');
check('specFromEvent بياخد الحرف مع Ctrl', specFromEvent(ev('K', { meta: true })).key === 'k', JSON.stringify(specFromEvent(ev('K', { meta: true }))));

// ---------- design analysis ----------
const makeImage = (w, h, paint) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b, a] = paint(x, y);
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
  }
  return { data, width: w, height: h };
};
check('rgbToHex بيرجّع hex كبير الحروف', rgbToHex(139, 92, 246) === '#8B5CF6', rgbToHex(139, 92, 246));
const red = rgbToHsl(255, 0, 0);
check('rgbToHsl بيحوّل الأحمر صح', red.h === 0 && red.s === 100 && red.l === 50, JSON.stringify(red));
check('contrastRatio أبيض/أسود = ٢١', contrastRatio([0, 0, 0], [255, 255, 255]) === 21, String(contrastRatio([0, 0, 0], [255, 255, 255])));

const split = makeImage(100, 100, (x) => (x < 60 ? [255, 255, 255, 255] : [200, 30, 30, 255]));
const palette = colorStats(split);
check('colorStats بيلاقي اللون الغالب بنسبته', palette.primary.hex === '#FFFFFF' && Math.abs(palette.primary.share - 0.6) < 0.05, `${palette.primary.hex} ${palette.primary.share}`);
check('وبيرجّع تاني لون مع HSL وCMYK', palette.secondary.rgb[0] > 180 && typeof palette.secondary.hsl.h === 'number' && typeof palette.secondary.cmyk.c === 'number', JSON.stringify(palette.secondary.hsl));
const clear = makeImage(40, 40, () => [0, 0, 0, 0]);
check('صورة شفافة بالكامل: مفيش ألوان والنسبة ١', colorStats(clear).colors.length === 0 && colorStats(clear).transparentShare === 1, String(colorStats(clear).transparentShare));

const band = makeImage(120, 120, (x, y) => (y >= 40 && y < 60 ? [20, 20, 20, 255] : [255, 255, 255, 255]));
const map = busyMap(band, { cell: 4 });
check('busyMap بيميّز الشريط الغامق عن الخلفية', map.empty > 0 && map.empty < map.cols * map.rows, `${map.empty}/${map.cols * map.rows}`);
const gaps = negativeSpace(map, { minArea: 0.01 });
check('negativeSpace بيلاقي فراغين فوق وتحت الشريط', gaps.regions.length === 2, JSON.stringify(gaps.regions.map((r) => `${r.x},${r.y},${r.w}×${r.h}`)));
check('وكل فراغ ليه إحداثيات ومساحة وشكل وثقة', gaps.regions.every((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && r.area > 0 && ['rect', 'blocky', 'irregular'].includes(r.shape) && r.confidence > 0), JSON.stringify(gaps.regions[0] && { shape: gaps.regions[0].shape, conf: gaps.regions[0].confidence }));
check('الفراغات الصغيرة جدًا بتتجاهل', negativeSpace(map, { minArea: 0.9 }).regions.length === 0, String(negativeSpace(map, { minArea: 0.9 }).regions.length));

const doc2 = {
  width: 1000, height: 1000,
  layers: [
    { id: 'a', name: 'A', type: 'shape', x: 100, y: 100, w: 200, h: 100, visible: true },
    { id: 'b', name: 'B', type: 'text', x: 100, y: 400, w: 200, h: 80, visible: true },
    { id: 'c', name: 'C', type: 'raster', x: 700, y: 100, w: 200, h: 100, visible: true }
  ]
};
const geo = geometry(doc2);
check('geometry بيلاقي محاذاة يسار بين طبقتين', geo.alignments.left.some((g) => g.layers.length === 2 && g.at === 100), JSON.stringify(geo.alignments.left));
check('وبيحسب الهوامش من حدود التصميم', geo.margins.left === 100 && geo.margins.top === 100 && geo.margins.right === 100, JSON.stringify(geo.margins));
check('وبيعدّ الأنواع', geo.counts.layers === 3 && geo.counts.texts === 1 && geo.counts.shapes === 1 && geo.counts.images === 1, JSON.stringify(geo.counts));
// two layers sit on the left, one on the right → the weight leans left (negative)
check('وبيحسب التوازن الأفقي (الوزن مايل شمال هنا)', geo.balance.horizontal < -0.05, String(geo.balance.horizontal));
check('وبيقيس نسبة التصميم واتجاهه', geo.size.ratio === 1 && geo.size.orientation === 'square', JSON.stringify(geo.size));
// a full-canvas layer is the background: it must not flatten every margin to zero
const withBg = geometry({ width: 1000, height: 1000, layers: [
  { id: 'bg', type: 'raster', x: 0, y: 0, w: 1000, h: 1000, visible: true },
  { id: 's', type: 'shape', x: 200, y: 300, w: 100, h: 100, visible: true }
] });
check('طبقة الخلفية بتتفصل عن عناصر المحتوى', withBg.backgroundLayers.length === 1 && withBg.contentLayers === 1, `${withBg.backgroundLayers.length}/${withBg.contentLayers}`);
check('والهوامش بتتحسب من المحتوى مش من الخلفية', withBg.margins.left === 200 && withBg.margins.top === 300 && withBg.margins.right === 700, JSON.stringify(withBg.margins));
const centered = geometry({ width: 100, height: 100, layers: [{ id: 'x', type: 'shape', x: 40, y: 40, w: 20, h: 20, visible: true }] });
check('طبقة في النص = توازن صفر', Math.abs(centered.balance.horizontal) < 0.01 && Math.abs(centered.balance.vertical) < 0.01, JSON.stringify(centered.balance));

const full = analyzeDesign({ doc: doc2, image: band });
check('analyzeDesign بيرجّع الأقسام التلاتة مع بعض', !!full.colors && !!full.negative && !!full.geometry && full.partial === false, JSON.stringify({ v: full.version, ms: full.tookMs }));
check('وبيقول إن النتيجة جزئية لو مفيش صورة', analyzeDesign({ doc: doc2 }).partial === true, '');

// ---------- diagnosis + suggestions ----------
const mkDoc = (layers, w = 1000, h = 1000) => ({ width: w, height: h, background: 'transparent', layers });
const crowded = mkDoc([
  { id: 't1', type: 'text', x: 10, y: 10, w: 300, h: 40, size: 10, color: '#000000', visible: true },
  { id: 's1', type: 'shape', x: 320, y: 10, w: 200, h: 200, visible: true },
  { id: 's2', type: 'shape', x: 322, y: 300, w: 200, h: 200, visible: true }
]);
const crowdAnalysis = {
  geometry: geometry(crowded),
  colors: { background: { rgb: [20, 20, 20], hex: '#141414' }, contrast: { min: 1.2, max: 3 }, lowContrast: true },
  negative: { regions: [{ id: 'gap-1', x: 0, y: 600, w: 1000, h: 400, area: 400000, share: 0.4, shape: 'rect', confidence: 0.9 }], coverage: 0.4 }
};
const dx = diagnose({ doc: crowded, analysis: crowdAnalysis });
const kinds = dx.issues.map((i) => i.id);
check('التشخيص بيلاقي الهامش الملزوق', kinds.includes('margin'), kinds.join(','));
check('وبيلاقي التباين الضعيف', kinds.includes('contrast'), kinds.join(','));
check('وبيلاقي المحاذاة شبه المتطابقة (٢px فرق)', kinds.includes('nearAlign'), kinds.join(','));
check('وبيلاقي النص الصغير (١٠px من ١٠٠٠)', kinds.includes('textSize:t1'), kinds.join(','));
check('وكل مشكلة ليها سبب ورقم وثقة', dx.issues.every((i) => i.why.length > 20 && i.confidence > 0 && i.severity >= 1), String(dx.issues.length));
check('والمشاكل مرتبة بالأهمية', dx.issues.every((x, i) => i === 0 || dx.issues[i - 1].severity >= x.severity), dx.issues.map((i) => i.severity).join(','));
const fixes = suggestFixes({ doc: crowded, analysis: crowdAnalysis, diagnosis: dx }).suggestions;
check('الاقتراحات فيها ترتيب الهوامش وتباين النص', fixes.some((x) => x.id === 'fix-margin') && fixes.some((x) => x.id === 'fix-contrast'), fixes.map((x) => x.id).join(','));
const marginFix = fixes.find((x) => x.id === 'fix-margin');
check('وكل اقتراح فيه قبل/بعد لكل طبقة', marginFix.changes.every((c) => c.before && c.after && Number.isFinite(c.after.x)), String(marginFix.changes.length));
check('والمعاينة بترجّع التغيير بدون ما تلمس المستند', previewSuggestion(crowded, marginFix).length === marginFix.changes.length && crowded.layers[0].x === 10, String(crowded.layers[0].x));
const balanced = mkDoc([{ id: 'c', type: 'shape', x: 400, y: 400, w: 200, h: 200, visible: true }]);
const cleanAnalysis = { geometry: geometry(balanced), colors: { background: { rgb: [255, 255, 255], hex: '#FFFFFF' }, contrast: { min: 12, max: 21 }, lowContrast: false }, negative: { regions: [], coverage: 0.3 } };
const clean = diagnose({ doc: balanced, analysis: cleanAnalysis });
check('التصميم المتوازن النضيف مابيتشخصش كغلط', !clean.issues.some((i) => i.kind === 'composition'), clean.issues.map((i) => i.id).join(','));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} unit checks passed`);
process.exit(passed === results.length ? 0 : 1);
