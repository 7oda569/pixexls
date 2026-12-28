import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4f E2E: canvas transforms — resize, rotate 90°, flip.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile19-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1300);

// a 1000x600 canvas with a gold stroke in the top-left and a blue stroke in the bottom-right
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  store.resizeCanvas(1000, 600, { scaleContent: false });
  const a = store.active;
  a.ops.push({ type: 'brush', color: '#e8b464', size: 120, hardness: 1, opacity: 1, points: [{ x: 150, y: 120 }] });
  a.ops.push({ type: 'brush', color: '#2b6cb0', size: 120, hardness: 1, opacity: 1, points: [{ x: 850, y: 480 }] });
  a.rev = 1; replayOps(a);
  store.commit('setup');
});
await wait(700);

const dims = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
check('the test canvas is 1000×600', dims.w === 1000 && dims.h === 600, JSON.stringify(dims));
const px = (x, y) => page.evaluate(([x, y]) => {
  const d = window.__pixexls.view.vctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}, [x, y]);
const goldBefore = await px(150, 120);
const blueBefore = await px(850, 480);
check('both strokes render before any transform', goldBefore[0] > 200 && blueBefore[2] > 120, `${goldBefore} / ${blueBefore}`);

// the document sheet exposes the transform controls
await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(700);
const controls = await page.evaluate(() => ({
  w: !!document.querySelector('#doc-w'), h: !!document.querySelector('#doc-h'),
  scale: !!document.querySelector('#doc-scale-toggle'), apply: !!document.querySelector('#doc-resize'),
  cw: !!document.querySelector('#doc-rot-cw'), ccw: !!document.querySelector('#doc-rot-ccw'),
  fh: !!document.querySelector('#doc-flip-h'), fv: !!document.querySelector('#doc-flip-v')
}));
check('document sheet has resize, rotate and flip controls', Object.values(controls).every(Boolean), JSON.stringify(controls));

// rotate 90° clockwise: dims swap and the gold stroke moves to the top-right
await page.click('#doc-rot-cw');
await wait(1200);
const rotated = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
check('rotating swaps the canvas dimensions', rotated.w === 600 && rotated.h === 1000, JSON.stringify(rotated));
const goldRot = await px(480, 150);
const blueRot = await px(120, 850);
check('rotation moves the strokes with the canvas', goldRot[0] > 200 && blueRot[2] > 120, `${goldRot} / ${blueRot}`);
await page.screenshot({ path: `${SHOTS}/170-rotated.png` });

// undo restores the original orientation
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await page.click('#btn-undo');
await wait(1000);
const undone = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
const goldBack = await px(150, 120);
check('undo brings back the original size and layout', undone.w === 1000 && undone.h === 600 && goldBack[0] > 200, `${JSON.stringify(undone)} ${goldBack}`);

// flip horizontal mirrors the artwork
await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(600);
await page.click('#doc-flip-h');
await wait(1000);
const goldFlipped = await px(850, 120);
const blueFlipped = await px(150, 480);
check('flip horizontal mirrors both strokes', goldFlipped[0] > 200 && blueFlipped[2] > 120, `${goldFlipped} / ${blueFlipped}`);
const flippedDims = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
check('flipping keeps the canvas size', flippedDims.w === 1000 && flippedDims.h === 600, JSON.stringify(flippedDims));

// flip back so the resize test starts from the known layout
await page.click('#doc-flip-h');
await wait(900);

// resize without scaling content keeps the artwork size
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.resizeScaleContent = false;
  document.querySelector('#doc-w').value = '1600';
  document.querySelector('#doc-h').value = '900';
});
await page.click('#doc-resize');
await wait(1100);
const resized = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
const goldUnscaled = await px(150, 120);
check('resize without scaling keeps the artwork in place', resized.w === 1600 && resized.h === 900 && goldUnscaled[0] > 200, `${JSON.stringify(resized)} ${goldUnscaled}`);

// resize with scaling grows the artwork with the canvas
await page.evaluate(() => {
  window.__pixexls.store.resizeScaleContent = true;
  document.querySelector('#doc-w').value = '800';
  document.querySelector('#doc-h').value = '450';
});
await page.click('#doc-resize');
await wait(1100);
const goldScaled = await px(75, 60);
const scaledDims = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
check('resize with scaling shrinks the artwork with the canvas', scaledDims.w === 800 && goldScaled[0] > 200, `${JSON.stringify(scaledDims)} ${goldScaled}`);
await page.screenshot({ path: `${SHOTS}/171-resized.png` });

// the transform survives a reload
await wait(900);
await page.reload({ waitUntil: 'networkidle2' });
await wait(1600);
const afterReload = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height }));
const goldReload = await px(75, 60);
check('the transformed canvas is saved and restored', afterReload.w === 800 && afterReload.h === 450 && goldReload[0] > 200, `${JSON.stringify(afterReload)} ${goldReload}`);

// exports use the new size
const exportSize = await page.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const store = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = store.doc.width; c.height = store.doc.height;
  renderDocument(store.doc, c.getContext('2d'), { scale: 1 });
  return [c.width, c.height];
});
check('the export render matches the new canvas size', exportSize[0] === 800 && exportSize[1] === 450, JSON.stringify(exportSize));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
