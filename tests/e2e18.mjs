import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4e E2E: clone stamp + spot healing.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile18-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1300);

const clientOf = (x, y) => page.evaluate(([x, y]) => {
  const v = window.__pixexls.view;
  const r = v.wrap.getBoundingClientRect();
  const z = window.__pixexls.store.view.zoom;
  return [r.left + x * z, r.top + y * z];
}, [x, y]);

const tap = async (x, y) => {
  const [cx, cy] = await clientOf(x, y);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await wait(60);
  await page.mouse.up();
  await wait(350);
};
const drag = async (x1, y1, x2, y2) => {
  const [cx1, cy1] = await clientOf(x1, y1);
  const [cx2, cy2] = await clientOf(x2, y2);
  await page.mouse.move(cx1, cy1);
  await page.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await page.mouse.move(cx1 + ((cx2 - cx1) * i) / 8, cy1 + ((cy2 - cy1) * i) / 8);
    await wait(30);
  }
  await page.mouse.up();
  await wait(500);
};
const px = (x, y) => page.evaluate(([x, y]) => {
  const d = window.__pixexls.view.vctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}, [x, y]);

// a beige raster layer with one gold patch and one red dot to heal
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  const a = store.active;
  a.name = 'Canvas';
  a.ops.push({ type: 'brush', color: '#d9cbb2', size: 380, hardness: 1, opacity: 1, points: [{ x: 200, y: 540 }, { x: 900, y: 540 }] });
  a.ops.push({ type: 'brush', color: '#e8b464', size: 220, hardness: 1, opacity: 1, points: [{ x: 300, y: 540 }] });
  a.ops.push({ type: 'brush', color: '#e02b2b', size: 60, hardness: 1, opacity: 1, points: [{ x: 700, y: 540 }] });
  a.rev = 1; replayOps(a);
  store.commit('setup');
});
await wait(500);

const beige = await px(540, 620);
const gold = await px(300, 540);
const red = await px(700, 540);
check('test layer has a beige body, a gold patch and a red dot', beige[0] > 190 && gold[0] > 200 && gold[2] < 130 && red[0] > 180 && red[1] < 80, `${beige} / ${gold} / ${red}`);

// the tool exists and shows its own options
const toolButtons = await page.evaluate(() => [...document.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool));
check('the toolbar has a clone & heal tool', toolButtons.includes('clone'), toolButtons.join(','));
await page.evaluate(() => window.__pixexls.store.setTool('clone'));
await wait(500);
const bar = await page.evaluate(() => ({
  mode: !!document.querySelector('#opt-clone-mode'),
  src: !!document.querySelector('#opt-clone-src'),
  size: !!document.querySelector('#opt-clone-size'),
  hard: !!document.querySelector('#opt-clone-hard'),
  op: !!document.querySelector('#opt-clone-op')
}));
check('clone options bar offers mode, source, size, hardness, opacity', bar.mode && bar.src && bar.size && bar.hard && bar.op, JSON.stringify(bar));

// first tap without a source asks for one, the next tap sets it
await tap(560, 700);
const askedForSource = await page.evaluate(() => window.__pixexls.store.clonePickSource);
check('painting before a source is picked asks for the source', askedForSource === true);
await tap(300, 540);
const source = await page.evaluate(() => window.__pixexls.store.toolSettings.clone);
check('tapping sets the clone source point', source.srcX === 300 && source.srcY === 540, JSON.stringify(source));

// clone the gold patch into the empty area at the bottom right
await page.evaluate(() => { window.__pixexls.store.toolSettings.clone.size = 140; window.__pixexls.store.toolSettings.clone.hardness = 0.9; });
await drag(840, 620, 870, 620);
const cloned = await px(855, 620);
check('clone stamp copies the source colour to the painted spot', cloned[0] > 180 && cloned[2] < 150, JSON.stringify(cloned));
await page.screenshot({ path: `${SHOTS}/160-clone.png` });

const opTypes = await page.evaluate(() => window.__pixexls.store.active.ops.map((o) => o.type));
check('the clone stroke is stored as a replayable op', opTypes.includes('clone'), opTypes.join(','));

// undo removes it
await page.click('#btn-undo');
await wait(600);
const afterUndo = await px(855, 620);
check('undo removes the clone stroke', afterUndo[3] < 5 || Math.abs(afterUndo[0] - beige[0]) < 12, JSON.stringify(afterUndo));

// redo puts the clone stroke back
await page.click('#btn-redo');
await wait(700);

// spot heal the red dot away
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.setCloneMode('heal');
  store.toolSettings.clone.size = 110;
  store.toolSettings.clone.opacity = 1;
});
await wait(400);
await drag(695, 535, 705, 545);
await wait(700);
const healed = await px(700, 540);
check('spot heal replaces the red dot with the surrounding colour', healed[0] < 230 && healed[1] > 150 && Math.abs(healed[0] - healed[2]) < 80, JSON.stringify(healed));
const healOps = await page.evaluate(() => window.__pixexls.store.active.ops.map((o) => o.type));
check('the heal stroke is stored as a replayable op', healOps.includes('heal'), healOps.join(','));
await page.screenshot({ path: `${SHOTS}/161-heal.png` });

// both strokes survive a reload (ops replay from the model)
await wait(900);
await page.reload({ waitUntil: 'networkidle2' });
await wait(1600);
const afterReload = await page.evaluate(() => {
  const ops = window.__pixexls.store.doc.layers.flatMap((l) => (l.ops || []).map((o) => o.type));
  return ops;
});
check('clone and heal ops are saved with the project', afterReload.includes('clone') && afterReload.includes('heal'), afterReload.join(','));
const clonedAfterReload = await px(855, 620);
check('the cloned pixels come back after a reload', clonedAfterReload[0] > 180 && clonedAfterReload[2] < 150, JSON.stringify(clonedAfterReload));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
