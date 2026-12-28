import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4k E2E: one-tap looks in the filters panel.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile24-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1400);

// a colourful layer: a warm and a cool patch on a mid grey base
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const a = store.addLayer('raster', { name: 'صورة' });
  a.ops.push({ type: 'brush', color: '#8a8a8a', size: 1400, hardness: 1, opacity: 1, points: [{ x: 540, y: 540 }] });
  a.ops.push({ type: 'brush', color: '#e8763c', size: 500, hardness: 1, opacity: 1, points: [{ x: 380, y: 420 }] });
  a.ops.push({ type: 'brush', color: '#3c7ee8', size: 500, hardness: 1, opacity: 1, points: [{ x: 720, y: 700 }] });
  a.rev = 1; replayOps(a);
  store.commit('setup');
});
await wait(800);

const px = (x, y) => page.evaluate(([x, y]) => {
  const d = window.__pixexls.view.vctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}, [x, y]);

const base = { warm: await px(380, 420), cool: await px(720, 700), corner: await px(60, 60) };

await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await wait(800);
const panel = await page.evaluate(() => ({
  looks: [...document.querySelectorAll('[data-look]')].map((b) => b.dataset.look),
  clear: !!document.querySelector('#look-clear'),
  note: !!document.querySelector('.small-note')
}));
check('filters panel lists the looks with a clear button', panel.looks.length >= 6 && panel.clear && panel.note, JSON.stringify(panel.looks));

// black and white look desaturates the colours
await page.click('[data-look="bw"]');
await wait(1000);
const bw = { warm: await px(380, 420), cool: await px(720, 700) };
const grey = (p) => Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]);
check('the B&W look removes the colour', grey(bw.warm) < 12 && grey(bw.cool) < 12, `${JSON.stringify(bw.warm)} / ${JSON.stringify(bw.cool)}`);
await page.screenshot({ path: `${SHOTS}/220-look-bw.png` });

// warm look shifts the picture and warms the whole frame
await page.click('[data-look="warm"]');
await wait(1000);
const warm = await px(380, 420);
check('the warm look changes the pixels', Math.abs(warm[0] - base.warm[0]) > 6 || Math.abs(warm[1] - base.warm[1]) > 6, `${base.warm} → ${warm}`);

// vintage look darkens the corners (vignette) and adds a grade
await page.click('[data-look="vintage"]');
await wait(1100);
const vintageCorner = await px(60, 60);
const vintageCentre = await px(540, 300);
check('the vintage look darkens the corners', vintageCorner[0] < base.corner[0] - 5 && vintageCentre[0] > vintageCorner[0], `corner ${base.corner} → ${vintageCorner}`);
await page.screenshot({ path: `${SHOTS}/221-look-vintage.png` });

// the look reaches the export render too
const exportPixel = await page.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const store = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = store.doc.width; c.height = store.doc.height;
  renderDocument(store.doc, c.getContext('2d'), { scale: 1 });
  const d = c.getContext('2d').getImageData(380, 420, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
});
check('the export render carries the look', Math.abs(exportPixel[0] - base.warm[0]) > 4 || Math.abs(exportPixel[1] - base.warm[1]) > 4, `${base.warm} → ${exportPixel}`);

// clearing the look restores the original pixels
await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await wait(700);
await page.click('#look-clear');
await wait(1100);
const cleared = { warm: await px(380, 420), corner: await px(60, 60) };
check('clearing the look restores the original pixels', Math.abs(cleared.warm[0] - base.warm[0]) < 6 && Math.abs(cleared.corner[0] - base.corner[0]) < 6, `${base.warm} → ${cleared.warm}`);

// a look can be undone and redone in the same session
await page.evaluate(() => window.__pixexls.store.applyLook('cinematic'));
await wait(900);
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await page.click('#btn-undo');
await wait(900);
const undone = await page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers[0];
  return { contrast: layer.adjust.contrast, vignette: layer.filters.vignette };
});
check('undo reverts the last look', undone.contrast === 0 && undone.vignette === 0, JSON.stringify(undone));
await page.click('#btn-redo');
await wait(900);
const redone = await page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers[0];
  return { contrast: layer.adjust.contrast, vignette: layer.filters.vignette };
});
check('redo brings the look back', redone.contrast === 20 && redone.vignette === 32, JSON.stringify(redone));

// a look survives a reload
await wait(1200);
await page.reload({ waitUntil: 'networkidle2' });
await wait(1700);
const afterReload = await page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers[0];
  return { contrast: layer.adjust.contrast, vignette: layer.filters.vignette };
});
check('a look is saved with the project', afterReload.contrast === 20 && afterReload.vignette === 32, JSON.stringify(afterReload));


check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
