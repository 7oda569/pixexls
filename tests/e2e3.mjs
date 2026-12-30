// Phase 2 E2E: filters, masks, background removal, and their persistence.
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
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile3-'))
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
const pt = (dx, dy) => ({ x: box.x + dx * zoom, y: box.y + dy * zoom });

async function drag(x1, y1, x2, y2, steps = 10) {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps);
    await new Promise((r) => setTimeout(r, 14));
  }
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 250));
}

// paint a thick band so filters have something to act on
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.toolSettings.brush.size = 120;
  store.toolSettings.brush.color = '#e8b464';
  store.setTool('brush');
});
const a = pt(200, 400), b = pt(800, 700);
await drag(a.x, a.y, b.x, b.y, 14);

// --- filters ---
const before = await page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const c = mod.flatten(window.__pixexls.store.doc);
  return c.toDataURL().length;
});
await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const r = document.querySelector('#fl-blur');
  r.value = 70;
  r.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 600));
const afterBlur = await page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const c = mod.flatten(window.__pixexls.store.doc);
  return { len: c.toDataURL().length, blur: window.__pixexls.store.active.filters.blur };
});
check('blur filter changes the rendered layer', afterBlur.blur === 70 && afterBlur.len !== before, `${before} → ${afterBlur.len}`);
await page.evaluate(() => {
  const r = document.querySelector('#fl-noise');
  r.value = 40;
  r.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 500));
const noiseState = await page.evaluate(() => window.__pixexls.store.active.filters);
check('grain filter sets its value', noiseState.noise === 40, JSON.stringify(noiseState));
await page.screenshot({ path: `${SHOTS}/20-filters.png` });
await page.evaluate(() => window.__pixexls.store.resetFilters());
await page.click('#sheet-close');

// --- mask ---
await page.evaluate(() => window.__pixexls.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => document.querySelector('#mk-add').click());
await new Promise((r) => setTimeout(r, 400));
const maskState = await page.evaluate(() => ({
  editing: window.__pixexls.store.maskEditing,
  hasMask: !!window.__pixexls.store.active.mask
}));
check('add mask turns on mask painting', maskState.hasMask && maskState.editing, JSON.stringify(maskState));
await page.click('#sheet-close');
const alphaBeforeMask = await page.evaluate(() => {
  const { view } = window.__pixexls;
  return view.vctx.getImageData(300, 450, 1, 1).data[3];
});
// eraser paints "hide" into the mask
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.toolSettings.eraser.size = 160;
  store.setTool('eraser');
});
const m1 = pt(280, 430), m2 = pt(340, 500);
await drag(m1.x, m1.y, m2.x, m2.y, 8);
const maskPixels = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  return {
    hidden: view.vctx.getImageData(300, 450, 1, 1).data[3],
    kept: view.vctx.getImageData(600, 650, 1, 1).data[3],
    ops: store.active.mask.ops.length
  };
});
check('mask hides only where it was painted', alphaBeforeMask > 0 && maskPixels.hidden === 0 && maskPixels.kept > 0 && maskPixels.ops === 1, JSON.stringify(maskPixels));
await page.evaluate(() => window.__pixexls.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => document.querySelector('#mk-invert').click());
await new Promise((r) => setTimeout(r, 500));
const inverted = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  return {
    hidden: view.vctx.getImageData(300, 450, 1, 1).data[3],
    kept: view.vctx.getImageData(600, 650, 1, 1).data[3],
    invert: store.active.mask.invert
  };
});
check('invert mask flips what is hidden', inverted.invert === true && inverted.hidden > 0 && inverted.kept === 0, JSON.stringify(inverted));
await page.screenshot({ path: `${SHOTS}/21-mask.png` });
await page.evaluate(() => document.querySelector('#mk-invert').click());
await new Promise((r) => setTimeout(r, 300));
await page.click('#sheet-close');

// --- background removal on an imported photo ---
await page.evaluate(() => {
  const input = document.querySelector('input[type=file]');
  input.id = 'import-input';
});
const inputEl = await page.$('#import-input');
await inputEl.uploadFile('/workspace/pixexls/tests/fixture2.png');
await new Promise((r) => setTimeout(r, 1000));
const imgLayer = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.ops?.some((o) => o.type === 'image'));
  return l ? { id: l.id, x: l.x, y: l.y, w: l.w, h: l.h } : null;
});
check('photo imported for background removal', !!imgLayer, JSON.stringify(imgLayer));
const corner = { x: imgLayer.x + 4, y: imgLayer.y + 4 };
const centre = { x: imgLayer.x + imgLayer.w / 2, y: imgLayer.y + imgLayer.h / 2 };
const beforeBg = await page.evaluate((p) => {
  const { view } = window.__pixexls;
  return { corner: view.vctx.getImageData(Math.round(p.cx), Math.round(p.cy), 1, 1).data[3],
    centre: view.vctx.getImageData(Math.round(p.mx), Math.round(p.my), 1, 1).data[3] };
}, { cx: corner.x, cy: corner.y, mx: centre.x, my: centre.y });
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.toolSettings.wand.tolerance = 60;
  store.setTool('wand');
});
await page.mouse.move(box.x + corner.x * zoom, box.y + corner.y * zoom);
await page.mouse.down();
await page.mouse.up();
await new Promise((r) => setTimeout(r, 1500));
const afterBg = await page.evaluate((p) => {
  const { view, store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.ops?.some((o) => o.type === 'image'));
  return { corner: view.vctx.getImageData(Math.round(p.cx), Math.round(p.cy), 1, 1).data[3],
    centre: view.vctx.getImageData(Math.round(p.mx), Math.round(p.my), 1, 1).data[3],
    maskOps: l.mask?.ops.length ?? 0 };
}, { cx: corner.x, cy: corner.y, mx: centre.x, my: centre.y });
check('tapping the background removes it and keeps the subject',
  beforeBg.corner > 0 && afterBg.corner < 90 && afterBg.centre > 200,
  `corner ${beforeBg.corner}→${afterBg.corner}, centre ${beforeBg.centre}→${afterBg.centre}, maskOps ${afterBg.maskOps}`);
await page.screenshot({ path: `${SHOTS}/22-bg-removed.png` });

// --- persistence of filters + mask ---
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.setActiveLayer(store.doc.layers.find((l) => l.type === 'raster' && !l.ops.some((o) => o.type === 'image')).id);
  store.setFilters({ vignette: 55 });
  store.addMask();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1600));
const restored = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const withMask = store.doc.layers.filter((l) => l.mask && l.mask.ops.length).length;
  const withFilters = store.doc.layers.filter((l) => l.filters && l.filters.vignette > 0).length;
  return { withMask, withFilters, layers: store.doc.layers.length };
});
check('masks and filters survive save + reload', restored.withMask >= 1 && restored.withFilters >= 1, JSON.stringify(restored));

// no raw translation keys leaking into the Arabic UI
await page.evaluate(() => window.__pixexls.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 400));
const leak = await page.evaluate(() => {
  const text = document.getElementById('sheet').innerText;
  const keys = ['bgRemove', 'bgSeed', 'bgEdges', 'tolerance', 'feather', 'addMask', 'editMask', 'maskHint', 'resetMask', 'invertMask', 'removeMask'];
  return keys.filter((k) => text.includes(k));
});
check('mask panel is fully translated (no raw keys)', leak.length === 0, leak.join(','));
await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise((r) => setTimeout(r, 300));
const leak2 = await page.evaluate(() => {
  const text = document.getElementById('sheet').innerText;
  return ['blur', 'sharpen', 'glow', 'noise', 'vignette', 'resetFilters'].filter((k) => text.includes(k));
});
check('filters panel is fully translated', leak2.length === 0, leak2.join(','));
await page.screenshot({ path: `${SHOTS}/23-filters-panel.png` });

check('no console/page errors in phase-2 pass', errors.length === 0, errors.slice(0, 4).join(' | '));

fs.writeFileSync(`${SHOTS}/results3.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
