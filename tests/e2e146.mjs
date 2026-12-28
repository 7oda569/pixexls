// Path boolean E2E: union / subtract / intersect on real layers — areas measured from the result
// geometry, the hole case checked in pixels, and one undo step putting both inputs back.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile146-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const run = (op, boxes) => page.evaluate(async ({ op, boxes }) => {
  const s = window.__pixexls.store;
  const pb = await import(new URL('js/engines/path-boolean.js', document.baseURI).href);
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  const ids = boxes.map((b) => {
    s.addLayer('shape', { shape: 'rect', x: b[0], y: b[1], w: b[2], h: b[3], fill: '#d92b2b', radius: 0 });
    return s.doc.layers[s.doc.layers.length - 1].id;
  });
  s.selectedLayerIds = ids;
  const before = s.doc.layers.length;
  const res = s.booleanPaths(op);
  const layer = s.doc.layers.find((l) => l.id === s.doc.activeLayerId);
  const contours = pb.layerContours(layer);
  const area = contours.reduce((sum, c) => sum + pb.polygonArea(c), 0);
  const signed = contours.reduce((sum, c) => {
    let a = 0;
    for (let i = 0; i < c.length; i += 1) { const p = c[i]; const q = c[(i + 1) % c.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return sum + a / 2;
  }, 0);
  const box = pb.contoursBounds(contours);
  return {
    res, before, after: s.doc.layers.length, type: layer?.type, contours: contours.length,
    area: Math.round(area), signedArea: Math.round(Math.abs(signed)), box: [Math.round(box.x), Math.round(box.y), Math.round(box.w), Math.round(box.h)],
    nodes: layer?.nodes?.length || 0, subPaths: (layer?.subPaths || []).length
  };
}, { op, boxes });

const uni = await run('union', [[100, 100, 100, 100], [150, 150, 100, 100]]);
check('الاتحاد بيرجّع طبقة مسار واحدة مكان الاتنين', uni.res.ok === true && uni.after === 1 && uni.type === 'path', `${uni.before}→${uni.after} · ${uni.type} · ${uni.res.contours} مسار`);
check('ومساحة الاتحاد = ١٧٥٠٠px²', uni.area === 17500, `${uni.area}px² · bbox ${uni.box.join(',')}`);
check('وحدوده ١٥٠×١٥٠ من (١٠٠,١٠٠)', uni.box.join(',') === '100,100,150,150', uni.box.join(','));

const sub = await run('subtract', [[100, 100, 100, 100], [150, 150, 100, 100]]);
check('الطرح = ٧٥٠٠px² (الأساس ناقص اللي فوقه)', sub.area === 7500, `${sub.area}px²`);
const inter = await run('intersect', [[100, 100, 100, 100], [150, 150, 100, 100]]);
check('التقاطع = ٢٥٠٠px²', inter.area === 2500, `${inter.area}px²`);

// Hole: subtracting a small shape that sits fully inside leaves an outer contour and an inner one.
const hole = await run('subtract', [[100, 100, 200, 200], [175, 175, 50, 50]]);
check('الطرح اللي بيعمل خرم بيرجّع مسارين (خارجي + داخلي)', hole.contours === 2 && hole.subPaths === 1, `${hole.contours} مسار · subPaths=${hole.subPaths}`);
check('ومساحته = ٤٠٠٠٠ − ٢٥٠٠ (الخرم بيتخصم)', hole.signedArea === 37500, `${hole.signedArea}px²`);

const pixels = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const cv = ee.flatten(s.doc, { scale: 1 });
  const px = (x, y) => { const d = cv.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
  const layer = s.doc.layers.find((l) => l.id === s.doc.activeLayerId);
  return { inside: px(120, 120), hole: px(200, 200), outside: px(20, 20), layerType: layer?.type, w: layer?.w, h: layer?.h };
});
check('الخرم مرسوم فاضي فعلًا في البكسلات', pixels.hole.join(',') === '255,255,255' && pixels.inside.join(',') === '217,43,43', `جوه ${pixels.inside.join(',')} · الخرم ${pixels.hole.join(',')}`);
check('وبرّه الشكل فاضي', pixels.outside.join(',') === '255,255,255', pixels.outside.join(','));

const undo = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.undo();
  return { count: s.doc.layers.length, types: s.doc.layers.map((l) => l.type).join('+') };
});
check('خطوة تراجع واحدة بترجّع الطبقتين', undo.count === 2 && undo.types === 'shape+shape', `${undo.count} · ${undo.types}`);

// A curve against a rect (non-tangent, so both real crossings exist). The invariant that must hold:
// |union| + |intersect| = |A| + |B|.
const curve = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const pb = await import(new URL('js/engines/path-boolean.js', document.baseURI).href);
  const build = () => {
    s.doc.layers = [];
    s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 120, h: 120, fill: '#2b6fd9', radius: 0 });
    const a = s.doc.layers[s.doc.layers.length - 1].id;
    s.addLayer('shape', { shape: 'ellipse', x: 170, y: 150, w: 130, h: 130, fill: '#2b6fd9' });
    const b = s.doc.layers[s.doc.layers.length - 1].id;
    return [a, b];
  };
  const areaOf = (ids, op) => {
    s.selectedLayerIds = ids;
    const res = s.booleanPaths(op);
    if (!res.ok) return { res };
    const layer = s.doc.layers.find((l) => l.id === s.doc.activeLayerId);
    const cs = pb.layerContours(layer);
    let signed = 0;
    for (const c of cs) { let a2 = 0; for (let i = 0; i < c.length; i += 1) { const q = c[i]; const r = c[(i + 1) % c.length]; a2 += q[0] * r[1] - r[0] * q[1]; } signed += a2 / 2; }
    return { res, area: Math.abs(signed), contours: cs.length };
  };
  const u = areaOf(build(), 'union');
  const i = areaOf(build(), 'intersect');
  const d = areaOf(build(), 'subtract');
  const shapeArea = 120 * 120;
  const ellipseArea = Math.PI * 65 * 65;
  return { u, i, d, sum: shapeArea + ellipseArea };
});
check('اتحاد مستطيل + بيضاوي بيرجّع مسار حقيقي', curve.u.res?.ok === true && curve.u.contours >= 1, JSON.stringify(curve.u.res));
check('والثابت |اتحاد| + |تقاطع| = |أ| + |ب|', Math.abs((curve.u.area + curve.i.area) - curve.sum) / curve.sum < 0.02, `${Math.round(curve.u.area)} + ${Math.round(curve.i.area)} = ${Math.round(curve.u.area + curve.i.area)} ≈ ${Math.round(curve.sum)}`);
check('والطرح = |أ| − |تقاطع|', Math.abs(curve.d.area - (14400 - curve.i.area)) / 14400 < 0.02, `${Math.round(curve.d.area)} ≈ ${Math.round(14400 - curve.i.area)}`);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 120, h: 120, fill: '#2b6fd9', radius: 0 });
  const a = s.doc.layers[s.doc.layers.length - 1].id;
  s.addLayer('shape', { shape: 'rect', x: 160, y: 160, w: 120, h: 120, fill: '#2b6fd9', radius: 0 });
  const b = s.doc.layers[s.doc.layers.length - 1].id;
  s.selectedLayerIds = [a, b];
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 800));
  const btns = [...document.querySelectorAll('[data-bool]')].map((x) => x.dataset.bool);
  const btn = document.querySelector('[data-bool="union"]');
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 400));
  return { btns, count: s.doc.layers.length, type: s.doc.layers[0]?.type, nodes: s.doc.layers[0]?.nodes?.length || 0 };
});
check('الأزرار التلاتة ظاهرة في لوحة الطبقات مع اختيار طبقتين', ui.btns.join(',') === 'union,subtract,intersect', ui.btns.join(','));
check('وزرار الاتحاد بينتج طبقة مسار', ui.count === 1 && ui.type === 'path' && ui.nodes > 3, `${ui.count} طبقة · ${ui.type} · ${ui.nodes} نقطة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
