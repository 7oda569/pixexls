import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4i E2E: grid overlay + snap to grid.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile22-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1400);

// one shape layer to move around
await page.evaluate(() => {
  const store = window.__pixexls.store;
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const l = store.addLayer('shape');
  store.updateLayer(l.id, { shape: 'rect', fill: '#2b6cb0', w: 200, h: 200, x: 300, y: 300, radius: 16 }, { label: 'setup', coalesce: false });
  store.commit('setup');
  store.setTool('move');
});
await wait(800);

const bar = await page.evaluate(() => ({
  grid: !!document.querySelector('#opt-grid'),
  snap: !!document.querySelector('#opt-snap'),
  size: !!document.querySelector('#opt-grid-size')
}));
check('move tool options offer grid, snap and grid size', bar.grid && bar.snap && bar.size, JSON.stringify(bar));

// overlay pixels: count drawn grid lines
const overlayInk = () => page.evaluate(() => {
  const v = window.__pixexls.view;
  const d = v.octx.getImageData(0, 0, v.overlay.width, v.overlay.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n += 1;
  return n;
});

const before = await overlayInk();
// turn the grid on with the real tool-option chip (it lives in the editor panel on phones)
await page.evaluate(() => document.querySelector('#opt-grid').click());
await wait(800);
const withGrid = await overlayInk();
check('turning the grid on draws it on the overlay', withGrid > before + 2000, `${before} → ${withGrid}`);
const lineHits = await page.evaluate(() => {
  const v = window.__pixexls.view;
  const at = (x, y) => v.octx.getImageData(x, y, 1, 1).data[3];
  const size = window.__pixexls.store.grid.size;
  return { onLine: at(size, 400), offLine: at(size + Math.round(size / 2), 400), size };
});
check('the grid is drawn on multiples of its size', lineHits.onLine > 10 && lineHits.offLine < 10, JSON.stringify(lineHits));
await page.screenshot({ path: `${SHOTS}/200-grid.png` });

// the grid is overlay-only, so the export render stays clean
const exportGridInk = await page.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const store = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = store.doc.width; c.height = store.doc.height;
  renderDocument(store.doc, c.getContext('2d'), { scale: 1 });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let gridPixels = 0;
  // a grid line would paint the otherwise empty row y = grid size
  const y = store.grid.size;
  for (let x = 0; x < c.width; x += 1) if (d[(y * c.width + x) * 4 + 3] > 0) gridPixels += 1;
  return gridPixels;
});
check('the grid never appears in the exported render', exportGridInk === 0, `${exportGridInk} painted pixels on a grid row`);

// snapping on: a drag lands on grid multiples
await page.evaluate(() => window.__pixexls.store.setGrid({ snap: true, on: true }));
await wait(700);
const snapOn = await page.evaluate(() => window.__pixexls.store.grid);
check('snap switches on with the grid', snapOn.snap === true && snapOn.on === true, JSON.stringify(snapOn));

const client = await page.evaluate(() => {
  const v = window.__pixexls.view;
  const r = v.wrap.getBoundingClientRect();
  const z = window.__pixexls.store.view.zoom;
  return [r.left + 400 * z, r.top + 400 * z, z];
});
const dragBy = async (dx, dy) => {
  await page.mouse.move(client[0], client[1]);
  await page.mouse.down();
  await page.mouse.move(client[0] + dx, client[1] + dy, { steps: 8 });
  await wait(120);
  await page.mouse.up();
  await wait(600);
};
await dragBy(37, 23);
const snapped = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers[0];
  return { x: l.x, y: l.y, size: store.grid.size };
});
check('a snapped drag lands on grid multiples', snapped.x % snapped.size === 0 && snapped.y % snapped.size === 0, JSON.stringify(snapped));

// snapping off: the same drag keeps exact pixels
await page.evaluate(() => window.__pixexls.store.setGrid({ snap: false }));
await wait(600);
const beforeFree = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers[0];
  return { x: l.x, y: l.y };
});
await dragBy(37, 23);
const free = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers[0];
  return { x: l.x, y: l.y };
});
check('with snap off the layer keeps exact pixel positions', free.x !== beforeFree.x && (free.x % 60 !== 0 || free.y % 60 !== 0), `${JSON.stringify(beforeFree)} → ${JSON.stringify(free)}`);

// grid size changes redraw at the new spacing
await page.evaluate(() => window.__pixexls.store.setGrid({ size: 120 }));
await wait(700);
const newSpacing = await page.evaluate(() => {
  const v = window.__pixexls.view;
  const at = (x, y) => v.octx.getImageData(x, y, 1, 1).data[3];
  return { at120: at(120, 400), at60: at(60, 400) };
});
check('changing the grid size redraws at the new spacing', newSpacing.at120 > 10 && newSpacing.at60 < 10, JSON.stringify(newSpacing));

// turning the grid off clears the overlay
await page.evaluate(() => window.__pixexls.store.setGrid({ on: false }));
await wait(800);
const off = await overlayInk();
check('turning the grid off clears it from the canvas', off <= before * 1.2, `${off} overlay pixels (baseline ${before})`);

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
