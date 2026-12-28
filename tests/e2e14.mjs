// Phase 4 E2E: merge down and flatten.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile14-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

// two painted layers
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  const a = store.active;
  a.ops.push({ type: 'brush', color: '#e8b464', size: 160, hardness: 1, opacity: 1, points: [{ x: 200, y: 300 }, { x: 800, y: 300 }] });
  a.rev = (a.rev || 0) + 1; replayOps(a);
  const b = store.addLayer('raster', { name: 'Second' });
  b.ops.push({ type: 'brush', color: '#2b6cb0', size: 160, hardness: 1, opacity: 1, points: [{ x: 200, y: 700 }, { x: 800, y: 700 }] });
  b.rev = 1; replayOps(b);
  store.commit('two-layers');
});
await new Promise((r) => setTimeout(r, 400));

const countOpaque = async () => page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1;
  return n;
});

const beforePixels = await countOpaque();
const beforeLayers = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
const merged = await page.evaluate(() => window.__pixexls.store.mergeDown());
check('merge down reduces the layer count', merged.ok && merged.layers === beforeLayers - 1, JSON.stringify(merged));
await new Promise((r) => setTimeout(r, 800));
const afterPixels = await countOpaque();
check('merged layer keeps both strokes', Math.abs(afterPixels - beforePixels) / beforePixels < 0.05, `${beforePixels} → ${afterPixels}`);

const stillTwoColours = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const top = view.vctx.getImageData(500, 300, 1, 1).data;
  const bottom = view.vctx.getImageData(500, 700, 1, 1).data;
  return { top: [top[0], top[1], top[2]], bottom: [bottom[0], bottom[1], bottom[2]] };
});
check('both colours survive the merge', stillTwoColours.top[0] > 180 && stillTwoColours.bottom[2] > 120, JSON.stringify(stillTwoColours));
await page.screenshot({ path: `${SHOTS}/120-merge.png` });

await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 500));
const undone = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('undo restores the two separate layers', undone === beforeLayers, `${undone} layers`);

// flatten
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.addLayer('shape', { shape: 'rect', fill: '#7bbf6a', x: 100, y: 900, w: 300, h: 120 });
  store.commit('add-shape');
});
await new Promise((r) => setTimeout(r, 400));
const flat = await page.evaluate(() => window.__pixexls.store.flattenLayers());
const afterFlat = await page.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.length, type: window.__pixexls.store.doc.layers[0].type }));
check('flatten leaves a single raster layer', flat.ok && afterFlat.layers === 1 && afterFlat.type === 'raster', JSON.stringify(afterFlat));
await new Promise((r) => setTimeout(r, 800));
const flatPixels = await countOpaque();
check('flatten keeps the artwork', flatPixels > beforePixels * 0.9, `${flatPixels} px`);

await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 500));
const afterUndoFlat = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('undo restores layers after flatten', afterUndoFlat > 1, `${afterUndoFlat} layers`);

check('no console/page errors in merge pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results14.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
