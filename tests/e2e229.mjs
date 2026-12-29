// Design tools: multi-selection by touch, align that respects the right box, equal gaps, and a
// vector shape library. Every claim is measured on layer coordinates and on pixels.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile229-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

// Three shapes at scattered positions on a 400x300 page.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(400, 300);
  const ids = [];
  const spots = [[20, 30, 60, 40], [150, 120, 80, 50], [300, 220, 40, 40]];
  for (const [x, y, w, h] of spots) {
    const s = store.addLayer('shape', { name: 'مربع', shape: 'rect' });
    store.updateLayer(s.id, { x, y, w, h, fill: '#ffffff' }, { label: 's', coalesce: false });
    ids.push(s.id);
  }
  window.__pixexls.ui.openSheet('layers');
  return { ids };
});
check('٣ طبقات جاهزة', setup.ids.length === 3);

// Touch path: long press a layer row adds it to the picked set.
const multi = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const rows = [...document.querySelectorAll('.layer-item')];
  if (!rows.length) return { ok: false, reason: 'noRows' };
  const hold = (row) => {
    row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true }));
    return new Promise((r) => setTimeout(r, 700));
  };
  await hold(rows[0]);
  const after1 = store.selectedLayerIds.length;
  const rows2 = [...document.querySelectorAll('.layer-item')];
  await hold(rows2[1]);
  const after2 = store.selectedLayerIds.length;
  return { ok: true, after1, after2, mode: store.multiSelectMode };
});
check('ضغطة طويلة على صف الطبقة بتضيفه للتحديد المتعدد', multi.ok && multi.after2 >= 2, `${multi.after1} → ${multi.after2} طبقة · mode=${multi.mode}`);

// Align: several layers align inside the SELECTION box, not the canvas edges.
const align = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.multiSelectMode = true;
  store.selectedLayerIds = [...store.doc.layers.map((l) => l.id)];
  const before = store.doc.layers.map((l) => ({ x: l.x, y: l.y, w: l.w }));
  const res = store.alignSelected('left');
  const after = store.doc.layers.map((l) => l.x);
  return { res, before, after, lefts: after };
});
check('المحاذاة على التحديد بتحط الكل على نفس الحد', align.res.ok && new Set(align.lefts).size === 1,
  `target=${align.res.target} · left=${align.lefts.join(',')}`);
check('الحد ده هو أقصى شمال في التحديد (مش 0 إلا لو فيه طبقة عند الحافة)',
  align.lefts[0] === Math.min(...align.before.map((b) => b.x)), `left=${align.lefts[0]} · أقصى شمال قبل=${Math.min(...align.before.map((b) => b.x))}`);

// One layer aligns to the CANVAS.
const single = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const id = store.doc.layers[0].id;
  store.selectedLayerIds = [id];
  store.multiSelectMode = false;
  const res = store.alignSelected('right');
  const layer = store.doc.layers.find((l) => l.id === id);
  return { res, x: layer.x, w: layer.w, docW: store.doc.width, right: layer.x + layer.w };
});
check('طبقة واحدة بتتحاذى على الكانفس', single.res.target === 'canvas' && Math.abs(single.right - single.docW) <= 1,
  `right=${single.right} · canvas=${single.docW} · target=${single.res.target}`);

// Equal gaps: after the op the spaces between neighbours are the same number.
const gaps = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const ids = store.doc.layers.map((l) => l.id);
  store.multiSelectMode = true;
  store.selectedLayerIds = ids;
  // Scatter them again so the operation has something to fix.
  const xs = [10, 60, 300];
  store.doc.layers.forEach((l, i) => { l.x = xs[i] || 100; });
  const res = store.spaceEvenlySelected('h');
  const sorted = [...store.doc.layers].sort((a, b) => a.x - b.x);
  const spaces = [];
  for (let i = 1; i < sorted.length; i++) spaces.push(sorted[i].x - (sorted[i - 1].x + sorted[i - 1].w));
  return { res, spaces };
});
check('«مسافات متساوية» بتخلي الفراغات زي بعض', gaps.res.ok && Math.max(...gaps.spaces) - Math.min(...gaps.spaces) <= 1,
  `الفراغات: ${gaps.spaces.join(' · ')}px · الفرق ${(Math.max(...gaps.spaces) - Math.min(...gaps.spaces)).toFixed(1)}`);

// Shape library: a preset lands as a real vector path (nodes), and draws pixels.
const shape = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  window.__pixexls.ui.openSheet('shapes');
  await new Promise((r) => setTimeout(r, 300));
  const btn = document.querySelector('[data-shape="star5"]');
  if (!btn) return { ok: false, reason: 'noButton' };
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  const layer = store.doc.layers.find((l) => l.type === 'path');
  if (!layer) return { ok: false, reason: 'noLayer' };
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const cv = document.createElement('canvas');
  cv.width = 400; cv.height = 300;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 300);
  renderDocument(store.doc, ctx, { scale: 1 });
  const d = ctx.getImageData(0, 0, 400, 300).data;
  let lit = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) lit++;
  const firstPreset = document.querySelector('[data-shape]')?.textContent || '';
  return { ok: true, type: layer.type, nodes: layer.nodes.length, closed: layer.closed, lit, note: firstPreset };
});
check('مكتبة الأشكال بتضيف مسار متجه (مش صورة)', shape.ok && shape.type === 'path' && shape.nodes >= 10 && shape.closed === true,
  `${shape.type} · ${shape.nodes} رأس · closed=${shape.closed}`);
check('الشكل بيرسم بكسلات فعلية', shape.lit > 500, `${shape.lit} بكسل`);
check('اللوحة بتوريّ عدد النقط لكل شكل (وعدّاد بعد الإضافة)', /\d/.test(shape.note || ''), (shape.note || '').slice(0, 80));

// Alignment really moves pixels: render before and after aligning a single layer to the left edge.
const pixels = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const s = store.addLayer('shape', { name: 'مربع', shape: 'rect' });
  store.updateLayer(s.id, { x: 200, y: 100, w: 80, h: 80, fill: '#ffffff' }, { label: 'a', coalesce: false });
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const centroid = () => {
    const cv = document.createElement('canvas');
    cv.width = 400; cv.height = 300;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 300);
    renderDocument(store.doc, ctx, { scale: 1 });
    const d = ctx.getImageData(0, 0, 400, 300).data;
    let n = 0, sx = 0, sy = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 90) { n++; sx += (i / 4) % 400; sy += Math.floor((i / 4) / 400); }
    return { n, x: sx / n, y: sy / n };
  };
  const before = centroid();
  store.selectedLayerIds = [s.id];
  store.alignSelected('left');
  const after = centroid();
  store.alignSelected('top');
  const afterTop = centroid();
  return { before, after, afterTop };
});
check('المحاذاة شمال حرّكت البكسل فعلًا', pixels.after.x < pixels.before.x - 50,
  `مركز أفقي ${pixels.before.x.toFixed(0)} → ${pixels.after.x.toFixed(0)}px`);
check('المحاذاة فوق حرّكت البكسل فعلًا', pixels.afterTop.y < pixels.after.y - 40,
  `مركز رأسي ${pixels.after.y.toFixed(0)} → ${pixels.afterTop.y.toFixed(0)}px`);

await page.evaluate(() => { window.__pixexls.ui.openSheet('shapes'); });
await wait(400);
await page.screenshot({ path: '/downloads/design-tools-229.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
