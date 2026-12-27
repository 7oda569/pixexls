// Unit tests — pure functions, no browser. Run: node tests/unit.mjs
// These cover the logic the E2E suites can only see through the UI: document
// validation, colour normalising, path maths, text layout, the frame tween and
// the keyboard-binding registry.
import { createDocument, validateDocument, modelDoc, clampDim, normalizeColor, sanitizeEffects, sanitizeFilters, makeId, DOC_VERSION, MAX_DIM, MIN_DIM } from '../js/engines/document-engine.js';
import { specLabel, specFromEvent, matchAction, defaultBindings } from '../js/core/shortcuts.js';
import { pathToSvgD, makeNode } from '../js/engines/path-engine.js';
import { wrapLines, parseSegments } from '../js/engines/text-engine.js';
import { interpolateFrames, lerpColor, EASINGS } from '../js/engines/animation-engine.js';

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

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} unit checks passed`);
process.exit(passed === results.length ? 0 : 1);
