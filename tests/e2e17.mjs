import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4d E2E: layer effects (drop shadow, outline, outer glow) — non-destructive + in exports.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile17-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1200);

// one square shape layer in the middle of the canvas
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { shape: 'rect', fill: '#2b6cb0', w: 400, h: 400, x: 340, y: 300, radius: 0 }, { label: 'setup', coalesce: false });
  store.commit('setup-shape');
});
await wait(500);

const px = (x, y) => page.evaluate(([x, y]) => {
  const d = window.__pixexls.view.vctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}, [x, y]);

const inside = await px(540, 500);
const below = await px(540, 706);
check('shape renders with a clean transparent area below it', inside[2] > 120 && below[3] < 10, `${inside} / ${below}`);

await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
const panel = await page.evaluate(() => ({
  toggles: document.querySelectorAll('[data-fx-toggle]').length,
  reset: !!document.querySelector('#fx-reset'),
  shadowSlider: !!document.querySelector('#fx-shadow-blur'),
  strokeColor: !!document.querySelector('#fx-stroke-color'),
  glowSlider: !!document.querySelector('#fx-glow-blur')
}));
check('layers panel offers shadow / outline / glow controls', panel.toggles === 3 && panel.reset && panel.shadowSlider && panel.strokeColor && panel.glowSlider, JSON.stringify(panel));

// drop shadow
await page.evaluate(() => document.querySelector('[data-fx-toggle="shadow"]').click());
await wait(800);
const shadowBelow = await px(540, 706);
const shadowInside = await px(540, 500);
check('drop shadow paints outside the shape', shadowBelow[3] > 30, JSON.stringify(shadowBelow));
check('drop shadow leaves the shape itself untouched', Math.abs(shadowInside[2] - inside[2]) < 6, `${inside} → ${shadowInside}`);
await page.screenshot({ path: `${SHOTS}/150-shadow.png` });

// outline
await page.evaluate(() => document.querySelector('[data-fx-toggle="stroke"]').click());
await wait(800);
const ring = await px(540, 295);
const ringOuter = await px(540, 275);
check('outline draws a light ring just outside the shape', ring[0] > 180 && ring[1] > 180 && ring[2] > 180, JSON.stringify(ring));
check('outline stays a ring, not a filled block', ringOuter[3] < 40 || ringOuter[0] > 180, JSON.stringify(ringOuter));

// glow
await page.evaluate(() => document.querySelector('[data-fx-toggle="glow"]').click());
await wait(800);
const glowLeft = await px(332, 500);
check('outer glow adds colour around the shape', glowLeft[3] > 15 && glowLeft[0] > glowLeft[2], JSON.stringify(glowLeft));
await page.screenshot({ path: `${SHOTS}/151-glow.png` });

// the render used by exports carries the effects too
const exportPixel = await page.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const store = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = store.doc.width; c.height = store.doc.height;
  const ctx = c.getContext('2d');
  renderDocument(store.doc, ctx, { scale: 1 });
  const d = ctx.getImageData(540, 706, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
});
check('the export render path includes the shadow', exportPixel[3] > 30, JSON.stringify(exportPixel));

// non-destructive: turning everything off returns the original pixels
await page.evaluate(() => {
  document.querySelector('[data-fx-toggle="shadow"]').click();
  document.querySelector('[data-fx-toggle="stroke"]').click();
  document.querySelector('[data-fx-toggle="glow"]').click();
});
await wait(900);
const afterOff = { below: await px(540, 706), inside: await px(540, 500) };
check('turning effects off restores the original pixels', afterOff.below[3] < 10 && Math.abs(afterOff.inside[2] - inside[2]) < 6, JSON.stringify(afterOff));

// effects survive save + reload
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const shape = store.doc.layers.find((l) => l.type === 'shape');
  store.setLayerEffect(shape.id, 'shadow', { on: true });
  store.setLayerEffect(shape.id, 'stroke', { on: true, width: 10 });
});
await wait(1200);
await page.reload({ waitUntil: 'networkidle2' });
await wait(1500);
const afterReload = await page.evaluate(() => {
  const shape = window.__pixexls.store.doc.layers.find((l) => l.type === 'shape');
  return { shadow: shape?.effects?.shadow?.on, stroke: shape?.effects?.stroke?.on, width: shape?.effects?.stroke?.width };
});
check('effects are saved with the project and survive a reload', afterReload.shadow === true && afterReload.stroke === true && afterReload.width === 10, JSON.stringify(afterReload));
const reloadPixels = await px(540, 706);
check('effects render again after the reload', reloadPixels[3] > 30, JSON.stringify(reloadPixels));

// undo removes an effect change
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
await page.evaluate(() => document.querySelector('[data-fx-toggle="glow"]').click());
await wait(700);
const glowOn = await page.evaluate(() => window.__pixexls.store.doc.layers.find((l) => l.type === 'shape').effects.glow.on);
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await wait(300);
await page.click('#btn-undo');
await wait(700);
const glowAfterUndo = await page.evaluate(() => window.__pixexls.store.doc.layers.find((l) => l.type === 'shape').effects.glow.on);
check('undo reverts an effect toggle', glowOn === true && glowAfterUndo === false, `${glowOn} → ${glowAfterUndo}`);

// reset clears every effect
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
await page.click('#fx-reset');
await wait(800);
const cleared = await page.evaluate(() => {
  const e = window.__pixexls.store.doc.layers.find((l) => l.type === 'shape').effects;
  return { shadow: e.shadow.on, stroke: e.stroke.on, glow: e.glow.on };
});
check('reset clears all effects at once', cleared.shadow === false && cleared.stroke === false && cleared.glow === false, JSON.stringify(cleared));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
