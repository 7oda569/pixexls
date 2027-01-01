// The cleanup plan, on documents whose answers are known because they were built by hand: two hidden
// layers, one outside the artboard, one locked, one kept. Nothing here touches a canvas.
import { analyseCleanup, applyCleanup, describePlan, outsidePixels, KEEP_FLAG } from '../js/engines/psd-clean.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const layer = (id, o = {}) => ({ id, name: o.name || id, type: o.type || 'raster', visible: o.visible !== false, locked: !!o.locked, x: o.x || 0, y: o.y || 0, w: o.w || 100, h: o.h || 100, ops: [{ type: 'image', x: 0, y: 0, w: o.w || 100, h: o.h || 100 }], ...(o.extra || {}) });
const doc = {
  width: 1000, height: 1000,
  groups: [{ id: 'g1', name: 'مجموعة مخفية', visible: false }],
  layers: [
    layer('visible', { name: 'ظاهر' }),
    layer('hidden1', { name: 'مخفي', visible: false }),
    layer('hiddenText', { name: 'نص مخفي', type: 'text', visible: false }),
    layer('inHiddenGroup', { name: 'جوه مجموعة مخفية', extra: { group: 'g1' } }),
    layer('outside', { name: 'برّا', x: 900, y: 900, w: 300, h: 300 }),
    layer('lockedHidden', { name: 'مقفول مخفي', visible: false, locked: true }),
    layer('kept', { name: 'سيبها', visible: false, extra: { [KEEP_FLAG]: true } }),
    layer('smart', { name: 'سمارت', w: 200, h: 200, extra: { smartId: 's1' } })
  ],
  // The picture a smart object carries lives in the document registry, not on the layer.
  smartObjects: { s1: { src: 'data:,', w: 2000, h: 2000, rev: 0 } }
};

const plan = analyseCleanup(doc);
check('1 · الخطة بتتكتب', plan.ok === true);
check('2 · الطبقتين المخفيتين + النص المخفي', plan.hidden.filter((e) => !e.hiddenByGroup).length === 2, plan.hidden.map((e) => e.name).join(', '));
check('3 · واللي جوه مجموعة مخفية معاهم', plan.hidden.some((e) => e.id === 'inHiddenGroup' && e.hiddenByGroup === true));
check('4 · والنص المخفي متسجل لوحده', plan.hiddenText.length === 1 && plan.hiddenText[0].id === 'hiddenText');
check('5 · اللي برّا الأرت بورد اتقاس بالبكسل', plan.outside.length === 1 && plan.outside[0].outsidePixels === 300 * 300 - 100 * 100, `${plan.outside[0] && plan.outside[0].outsidePixels}`);
check('6 · المقفول والمعلّم «سيبها» ما اتلمسوش', plan.kept.length === 2 && plan.hidden.every((e) => e.id !== 'lockedHidden' && e.id !== 'kept'), plan.kept.map((e) => `${e.name}:${e.reason}`).join(' · '));
check('7 · السمارت اللي أكبر من مقاسه اتلقط', plan.oversized.length === 1 && plan.oversized[0].id === 'smart', String(plan.oversized[0] && plan.oversized[0].smartExtra));
check('8 · الإجمالي مجموع البنود', plan.totals.bytesTotal === plan.totals.bytesHidden + plan.totals.bytesOutside + plan.totals.bytesSmart);
check('9 · الخطة بتوصف نفسها بالكلام', /3 طبقة مخفية|3 طبقة/.test(describePlan(plan)), describePlan(plan).slice(0, 90));

// 10 · applying removes exactly the hidden ones and crops the outside one, and says so
const out = applyCleanup(doc, plan);
check('10 · التنفيذ بيشيل ٣ بس (المخفي + بتاع المجموعة)', out.ok && out.removed.length === 3 && !out.removed.includes('lockedHidden') && !out.removed.includes('kept'), out.removed.join(','));
const croppedLayer = out.layers.find((l) => l.id === 'outside');
check('11 · واللي برّا اتقص على الأرت بورد', croppedLayer.w === 100 && croppedLayer.h === 100 && croppedLayer.x === 900, `${croppedLayer.w}×${croppedLayer.h} @ ${croppedLayer.x},${croppedLayer.y}`);
check('12 · والأصل ما اتغيرش (التراجع ممكن)', doc.layers.length === 8 && doc.layers.find((l) => l.id === 'outside').w === 300);

// 13 · a clean document produces an empty plan, not a surprise
const clean = analyseCleanup({ width: 100, height: 100, groups: [], layers: [layer('a', { w: 50, h: 50 })] });
check('13 · مستند نضيف = خطة فاضية', clean.totals.layersRemoved === 0 && clean.totals.pixelsOutside === 0 && clean.totals.bytesTotal === 0);

// 14 · a layer exactly on the artboard edge is not «outside»
check('14 · الطبقة اللي على الحد بالظبط مش برّا', outsidePixels({ x: 0, y: 0, w: 1000, h: 1000 }, { width: 1000, height: 1000 }) === 0);


// 15 · a smart object whose picture is far bigger than the place it fills is counted, and the count comes
// from doc.smartObjects — the field the layer never had is why this number stayed at zero for a release
const smartDoc = {
  width: 1000, height: 1000, groups: [],
  layers: [layer('s1', { w: 100, h: 100, extra: { smartId: 'smart-1' } })],
  smartObjects: { 'smart-1': { src: 'data:,', w: 800, h: 800, rev: 0 } }
};
const smartPlan = analyseCleanup(smartDoc);
check('15 · الـsmart object الكبير بيتعدّ', smartPlan.oversized.length === 1 && smartPlan.totals.bytesSmart > 0, `${smartPlan.oversized.length} · ${smartPlan.totals.bytesSmart} بايت`);
check('16 · ومصدره ومقاسه اللي بيظهر مكتوبين', smartPlan.oversized[0].smartSource?.w === 800 && smartPlan.oversized[0].smartSource?.shownW === 100, JSON.stringify(smartPlan.oversized[0].smartSource));

// 17 · a smart object whose picture is about the size it fills is not touched
const tightDoc = { ...smartDoc, smartObjects: { 'smart-1': { src: 'data:,', w: 110, h: 110, rev: 0 } } };
check('17 · الـsmart object اللي مصدره قريب من مقاسه مش بيتلمس', analyseCleanup(tightDoc).oversized.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
