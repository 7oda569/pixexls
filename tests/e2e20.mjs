import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4g E2E: multi-layer selection, align/distribute, and moving layers together.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile20-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1300);

// three shape layers, deliberately scattered
await page.evaluate(() => {
  const store = window.__pixexls.store;
  // start from an empty document so only the three test layers exist
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const mk = (x, y, fill) => {
    const l = store.addLayer('shape');
    store.updateLayer(l.id, { shape: 'rect', fill, w: 160, h: 160, x, y, radius: 12 }, { label: 'setup', coalesce: false });
    return l.id;
  };
  mk(120, 140, '#e8b464');
  mk(430, 520, '#2b6cb0');
  mk(760, 240, '#7cb342');
  store.commit('setup-shapes');
});
await wait(600);

await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
const chips = await page.evaluate(() => ({
  multi: !!document.querySelector('#layer-multi'),
  all: !!document.querySelector('#sel-all-layers')
}));
check('layers panel has multi-select and select-all', chips.multi && chips.all, JSON.stringify(chips));

// turn on multi-select and pick two layers by tapping their rows
await page.click('#layer-multi');
await wait(600);
const rows = await page.evaluate(() => [...document.querySelectorAll('.layer-item')].map((r) => r.dataset.id));
await page.evaluate(() => { window.__pixexls.store.clearLayerSelection(); window.__pixexls.ui.openSheet('layers'); });
await wait(500);
await page.evaluate((id) => document.querySelector(`.layer-item[data-id="${id}"]`).click(), rows[0]);
await wait(400);
await page.evaluate((id) => document.querySelector(`.layer-item[data-id="${id}"]`).click(), rows[1]);
await wait(500);
const picked = await page.evaluate(() => ({
  mode: window.__pixexls.store.multiSelectMode,
  ids: window.__pixexls.store.selectedLayerIds.length,
  marks: document.querySelectorAll('.layer-item.picked').length,
  alignRow: !!document.querySelector('[data-align="left"]')
}));
check('multi-select mode lets two layers be picked together', picked.mode === true && picked.ids === 2 && picked.marks === 2, JSON.stringify(picked));
check('align and distribute controls appear with a multi-selection', picked.alignRow === true);
await page.screenshot({ path: `${SHOTS}/180-multiselect.png` });

// align both to the left edge
await page.click('[data-align="left"]');
await wait(800);
const leftAligned = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return store.selectedLayerIds.map((id) => store.doc.layers.find((l) => l.id === id).x);
});
check('align left puts every selected layer on the canvas edge', leftAligned.every((x) => x === 0), JSON.stringify(leftAligned));

// align to the horizontal centre
await page.click('[data-align="hcenter"]');
await wait(800);
const centred = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return store.selectedLayerIds.map((id) => {
    const l = store.doc.layers.find((x) => x.id === id);
    return { x: l.x, centre: l.x + l.w / 2, docCentre: store.doc.width / 2 };
  });
});
check('align centre puts every selected layer on the middle line', centred.every((c) => Math.abs(c.centre - c.docCentre) <= 1), JSON.stringify(centred));

// select all three and distribute them vertically
await page.click('#sel-all-layers');
await wait(700);
const allSelected = await page.evaluate(() => window.__pixexls.store.selectedLayerIds.length);
check('select all picks every unlocked layer', allSelected === 3, `${allSelected} layers`);
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const ids = store.selectedLayerIds;
  const ys = [0, 400, 900];
  ids.forEach((id, i) => { const l = store.doc.layers.find((x) => x.id === id); l.y = ys[i]; l.h = 100; });
});
await page.click('[data-dist="v"]');
await wait(800);
const spread = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return store.selectedLayerIds
    .map((id) => { const l = store.doc.layers.find((x) => x.id === id); return l.y + l.h / 2; })
    .sort((a, b) => a - b);
});
const gaps = spread.slice(1).map((v, i) => Math.round(v - spread[i]));
check('distribute spreads the layers with even gaps', Math.abs(gaps[0] - gaps[1]) <= 2, JSON.stringify({ spread, gaps }));

// the canvas drag moves the whole selection
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.setTool('move');
  store.selectAllLayers();
});
await wait(500);
const before = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return store.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y }));
});
const client = await page.evaluate(() => {
  const v = window.__pixexls.view;
  const r = v.wrap.getBoundingClientRect();
  const z = window.__pixexls.store.view.zoom;
  return [r.left + 540 * z, r.top + 540 * z, z];
});
await page.mouse.move(client[0], client[1]);
await page.mouse.down();
await page.mouse.move(client[0] + 40, client[1] + 25, { steps: 6 });
await wait(120);
await page.mouse.up();
await wait(700);
const after = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return store.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y }));
});
const deltas = before.map((b, i) => ({ dx: after[i].x - b.x, dy: after[i].y - b.y }));
const allMoved = deltas.every((d) => d.dx > 5 && d.dy > 3);
const sameDelta = deltas.every((d) => d.dx === deltas[0].dx && d.dy === deltas[0].dy);
check('dragging on the canvas moves every selected layer by the same amount', allMoved && sameDelta, JSON.stringify(deltas));

// undo puts them back together
await page.click('#btn-undo');
await wait(800);
const undone = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y })));
const back = undone.every((u, i) => u.x === before[i].x && u.y === before[i].y);
check('undo returns the whole group to its old positions', back, JSON.stringify(undone.map((u, i) => [u.x - before[i].x, u.y - before[i].y])));

// selections survive the panel reopening but clear when multi-select is turned off
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
const stillSelected = await page.evaluate(() => window.__pixexls.store.selectedLayerIds.length);
check('the selection is still there when the panel reopens', stillSelected === 3, `${stillSelected} layers`);
await page.click('#layer-multi');
await wait(600);
const cleared = await page.evaluate(() => ({ mode: window.__pixexls.store.multiSelectMode, ids: window.__pixexls.store.selectedLayerIds.length }));
check('turning multi-select off clears the selection', cleared.mode === false && cleared.ids === 0, JSON.stringify(cleared));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
