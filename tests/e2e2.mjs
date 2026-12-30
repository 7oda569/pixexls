// Second E2E pass: import, drag-reorder, eraser pixels, text pixels, autosave, adjustments.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = [];
const errors = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile2-'))
});
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
// The first-run card arrived after this test was written and covers the canvas and the toolbar, so
// clicks landed on the card and nothing was selected or painted. Dismiss it the way a user does.
await page.evaluate(async () => {
  try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {}
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
await new Promise((r) => setTimeout(r, 1200));

const box = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const zoom = await page.evaluate(() => window.__pixexls.store.view.zoom);
const docPt = (dx, dy) => ({ x: box.x + dx * zoom, y: box.y + dy * zoom });

async function drag(x1, y1, x2, y2, steps = 10) {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps);
    await new Promise((r) => setTimeout(r, 14));
  }
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 200));
}

// --- import an image file ---
const imgPath = '/workspace/pixexls/tests/fixture.png';
await page.evaluate(() => {
  const input = document.querySelector('input[type=file]');
  input.id = 'import-input';
});
const inputEl = await page.$('#import-input');
await inputEl.uploadFile(imgPath);
await new Promise((r) => setTimeout(r, 900));
const imported = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.ops?.some((o) => o.type === 'image'));
  return l ? { name: l.name, w: l.w, h: l.h, ops: l.ops.length } : null;
});
check('image import creates an image layer', !!imported && imported.ops === 1, JSON.stringify(imported));
await page.screenshot({ path: `${SHOTS}/10-import.png` });

// --- eraser really clears pixels ---
const paint = docPt(300, 700);
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const raster = store.doc.layers.find((l) => l.type === 'raster' && !l.ops.some((o) => o.type === 'image'));
  store.setActiveLayer(raster.id);
  store.setTool('brush');
  store.toolSettings.brush.color = '#ff0000';
});
await drag(paint.x, paint.y, paint.x + 40, paint.y, 8);
const alphaAfterPaint = await page.evaluate((p) => {
  const { view, store } = window.__pixexls;
  const d = view.vctx.getImageData(310, 700, 1, 1).data;
  return d[3];
}, paint);
await page.evaluate(() => { window.__pixexls.store.setTool('eraser'); });
await drag(paint.x - 10, paint.y, paint.x + 60, paint.y, 10);
const alphaAfterErase = await page.evaluate(() => {
  const { view } = window.__pixexls;
  return view.vctx.getImageData(310, 700, 1, 1).data[3];
});
check('eraser removes painted pixels', alphaAfterPaint > 0 && alphaAfterErase === 0, `paint=${alphaAfterPaint} erase=${alphaAfterErase}`);

// --- lasso selection ---
await page.evaluate(() => { window.__pixexls.store.setTool('lasso'); });
const a = docPt(500, 500);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
for (const [dx, dy] of [[60, 0], [60, 60], [0, 60], [-60, 60], [-60, 0], [-60, -60], [0, -60]]) {
  await page.mouse.move(a.x + dx * zoom, a.y + dy * zoom);
  await new Promise((r) => setTimeout(r, 16));
}
await page.mouse.up();
await new Promise((r) => setTimeout(r, 250));
const lasso = await page.evaluate(() => ({ active: window.__pixexls.store.selection.active, mode: window.__pixexls.store.selection.mode }));
check('lasso selection commits a path', lasso.active && lasso.mode === 'lasso', JSON.stringify(lasso));
await page.evaluate(() => window.__pixexls.store.deselect());

// --- text renders visible pixels ---
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.addLayer('text', { text: 'PIXEXLS تجربة', size: 90, color: '#ffffff' });
  layer.x = 80; layer.y = 300;
  store.commit('text-test');
});
await new Promise((r) => setTimeout(r, 600));
const textPixels = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.type === 'text');
  const cw = view.view.width, ch = view.view.height;
  const x = Math.round(l.x), y = Math.round(l.y);
  const w = Math.max(1, Math.round(Math.min(l.w, cw - x)));
  const h = Math.max(1, Math.round(Math.min(l.h, ch - y)));
  const img = view.vctx.getImageData(x, y, w, h).data;
  let n = 0;
  for (let i = 3; i < img.length; i += 4) if (img[i] > 20) n += 1;
  return n;
});
check('text layer paints real glyph pixels', textPixels > 200, `${textPixels} px`);
await page.screenshot({ path: `${SHOTS}/11-text-render.png` });

// --- drag reorder in the layers panel ---
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 500));
const before = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.type).join(','));
const handles = await page.evaluate(() => {
  // scoped to the open sheet: the desktop dock renders its own copy of the same list
  const rows = [...document.querySelectorAll('#sheet-body .layer-item')];
  // a row hidden under the sheet header is not a drop target, so bring the second row into view
  rows[1].scrollIntoView({ block: 'center' });
  const first = rows[0].querySelector('[data-drag]').getBoundingClientRect();
  const second = rows[1].getBoundingClientRect();
  return [
    { x: first.x + first.width / 2, y: first.y + first.height / 2, id: rows[0].dataset.id },
    { x: second.x + second.width / 2, y: second.y + second.height - 8, id: rows[1].dataset.id }
  ];
});
await drag(handles[0].x, handles[0].y, handles[1].x, handles[1].y, 14);
await new Promise((r) => setTimeout(r, 500));
const after = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.type).join(','));
const dupIds = await page.evaluate(() => {
  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
});
check('drag on the handle reorders layers', before !== after, `${before} → ${after}`);
check('مفيش ids مكررة في الصفحة', dupIds.length === 0, dupIds.slice(0, 3).join(', '));
await page.screenshot({ path: `${SHOTS}/12-reorder.png` });
await page.click('#sheet-close');

// --- adjustments change pixels (levels) ---
const beforeHash = await page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const c = mod.flatten(window.__pixexls.store.doc);
  return c.toDataURL().length + ':' + c.toDataURL().slice(500, 560);
});
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.setActiveLayer(store.doc.layers.find((l) => l.type === 'text').id);
  store.setAdjust({ levels: { inBlack: 20, inWhite: 200, gamma: 1.4, outBlack: 10, outWhite: 245 } });
});
await new Promise((r) => setTimeout(r, 500));
const afterHash = await page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const c = mod.flatten(window.__pixexls.store.doc);
  return c.toDataURL().length + ':' + c.toDataURL().slice(500, 560);
});
check('levels adjustment changes rendered pixels', beforeHash !== afterHash, `${beforeHash.slice(0, 14)} vs ${afterHash.slice(0, 14)}`);

// --- curves adjustment through the panel ---
await page.evaluate(() => window.__pixexls.ui.openSheet('adjust'));
await new Promise((r) => setTimeout(r, 400));
const curvesBox = await page.evaluate(() => {
  const el = document.querySelector('#curves-canvas');
  el.scrollIntoView({ block: 'center' });
  const c = el.getBoundingClientRect();
  return { x: c.x, y: c.y, w: c.width, h: c.height };
});
await new Promise((r) => setTimeout(r, 250));
await page.mouse.move(curvesBox.x + curvesBox.w * 0.5, curvesBox.y + curvesBox.h * 0.5);
await page.mouse.down();
await page.mouse.move(curvesBox.x + curvesBox.w * 0.5, curvesBox.y + curvesBox.h * 0.2, { steps: 6 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 400));
const curveState = await page.evaluate(() => {
  const c = window.__pixexls.store.active.adjust.curves;
  return c ? c.length : 0;
});
check('dragging on the curve adds a control point', curveState >= 3, `points=${curveState}`);
await page.screenshot({ path: `${SHOTS}/13-curves.png` });
await page.click('#sheet-close');

// --- autosave lands in IndexedDB ---
await new Promise((r) => setTimeout(r, 1500));
const autosave = await page.evaluate(async () => {
  const { storage } = await import('./js/engines/storage-engine.js');
  const list = await storage.list();
  return { count: list.length, name: list[0]?.name, state: window.__pixexls.store.saveState };
});
check('autosave wrote the project to IndexedDB', autosave.count >= 1 && autosave.state === 'saved', JSON.stringify(autosave));

// --- layout sanity: no horizontal page overflow at phone width ---
const layout = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  clientW: document.documentElement.clientWidth,
  toolbar: document.getElementById('toolbar').scrollWidth >= document.getElementById('toolbar').clientWidth
}));
check('no horizontal overflow on a phone viewport', layout.scrollW <= layout.clientW + 1, JSON.stringify(layout));

check('no console/page errors in pass 2', errors.length === 0, errors.slice(0, 4).join(' | '));

fs.writeFileSync(`${SHOTS}/results2.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
