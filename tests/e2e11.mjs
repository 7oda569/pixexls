// Phase 3 E2E: denoise + clarity filters, and cropping the document to a selection.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile11-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

const box = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const zoom = await page.evaluate(() => window.__pixexls.store.view.zoom);
const at = (dx, dy) => ({ x: box.x + dx * zoom, y: box.y + dy * zoom });
async function drag(p1, p2, steps = 10) {
  await page.mouse.move(p1.x, p1.y); await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(p1.x + ((p2.x - p1.x) * i) / steps, p1.y + ((p2.y - p1.y) * i) / steps);
    await new Promise((r) => setTimeout(r, 12));
  }
  await page.mouse.up(); await new Promise((r) => setTimeout(r, 200));
}

// paint something with texture so the filters have pixels to work on
await page.evaluate(() => {
  const store = window.__pixexls.store;
  // a noisy image layer: random grey speckle, which is exactly what denoise targets
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(600, 600);
  let seed = 42;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 20) % 256;
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  store.addImageLayer(c.toDataURL('image/png'), 600, 600, 'Noise');
  store.commit('noise-fixture');
});
await new Promise((r) => setTimeout(r, 900));
await new Promise((r) => setTimeout(r, 300));

const stats = async () => page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let n = 0, sum = 0, sumSq = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) continue;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    n += 1; sum += lum; sumSq += lum * lum;
  }
  const mean = sum / Math.max(1, n);
  return { n, mean: Math.round(mean), sd: Math.round(Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean))) };
});

const before = await stats();
await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const d = document.querySelector('#fl-denoise'); d.value = 100; d.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 1200));
const afterDenoise = await stats();
check('denoise reduces pixel variance', afterDenoise.sd < before.sd, `sd ${before.sd} → ${afterDenoise.sd}`);
const denoiseVal = await page.evaluate(() => window.__pixexls.store.active.filters.denoise);
check('denoise value is stored on the layer', denoiseVal === 100, `denoise=${denoiseVal}`);

await page.evaluate(() => {
  const c = document.querySelector('#fl-clarity'); c.value = 80; c.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 900));
const clarityVal = await page.evaluate(() => window.__pixexls.store.active.filters.clarity);
const afterClarity = await stats();
check('clarity raises local contrast', clarityVal === 80 && afterClarity.sd >= afterDenoise.sd, `sd ${afterDenoise.sd} → ${afterClarity.sd}`);
await page.evaluate(() => window.__pixexls.store.resetFilters());
await page.evaluate(() => window.__pixexls.ui.closeSheet());

// --- crop the document to a selection ---
await page.click('[data-tool="select-rect"]');
await drag(at(300, 300), at(700, 700));
const cropRes = await page.evaluate(() => window.__pixexls.store.cropToSelection());
check('crop uses the selection size', cropRes.ok && Math.abs(cropRes.width - 400) <= 2 && Math.abs(cropRes.height - 400) <= 2, JSON.stringify(cropRes));
const docSize = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, canvasW: window.__pixexls.view.view.width }));
check('document and view canvas resize after crop', docSize.w === cropRes.width && docSize.canvasW === cropRes.width, JSON.stringify(docSize));

const painted = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1;
  return n;
});
check('artwork survives the crop (pixels still there)', painted > 1000, `${painted} px`);
await page.screenshot({ path: `${SHOTS}/95-crop.png` });

await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 400));
const undone = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
check('undo restores the pre-crop document size', undone.w === 1080 && undone.h === 1080, JSON.stringify(undone));

// The filters panel also offers colour presets; "reset filters" must clear those too,
// otherwise the button says reset while a cinematic look stays on the layer.
const resetLook = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const layer = store.active || store.doc.layers[0];
  store.bus.emit('layer:selected', layer.id);
  store.applyLook('cinematic');
  const applied = { ...(store.active.adjust || {}) };
  store.resetFilters();
  const cleared = { ...(store.active.adjust || {}) };
  return { applied, cleared, filters: store.active.filters };
});
check('«تصفير الفلاتر» بيمسح بريزت الألوان كمان', resetLook.applied.contrast !== 0 && resetLook.cleared.contrast === 0 && resetLook.cleared.saturation === 0, `${JSON.stringify(resetLook.applied)} → ${JSON.stringify(resetLook.cleared)}`);

check('no console/page errors in phase-3 pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results11.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
