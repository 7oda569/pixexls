import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4b E2E: version history (snapshots + restore + persistence).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile15-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1200);

// a painted layer so the snapshot has real content
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  const a = store.active;
  a.ops.push({ type: 'brush', color: '#e8b464', size: 140, hardness: 1, opacity: 1, points: [{ x: 200, y: 400 }, { x: 800, y: 400 }] });
  a.rev = 1; replayOps(a);
  store.commit('paint');
});
await wait(300);
const baseLayers = await page.evaluate(() => window.__pixexls.store.doc.layers.length);

// sheet opens with its controls
await page.evaluate(() => window.__pixexls.ui.openSheet('versions'));
await wait(500);
const sheetUi = await page.evaluate(() => ({
  title: (document.querySelector('#sheet-title') || {}).textContent || '',
  hasSave: !!document.querySelector('#ver-save'),
  hasLabel: !!document.querySelector('#ver-label'),
  hasList: !!document.querySelector('#ver-list')
}));
check('version sheet opens with save + label + list', sheetUi.hasSave && sheetUi.hasLabel && sheetUi.hasList, JSON.stringify(sheetUi));
check('sheet title is translated', !/versionHistory|saveVersion/.test(sheetUi.title) && sheetUi.title.trim().length > 0, sheetUi.title);
await page.screenshot({ path: `${SHOTS}/130-versions-empty.png` });

// save a labelled version
await page.type('#ver-label', 'نسخة أولى');
await page.click('#ver-save');
await wait(700);
const afterFirst = await page.evaluate(async () => {
  const list = await window.__pixexls.store.listVersions();
  return { count: list.length, label: list[0] && list[0].label, layers: list[0] && list[0].layers, id: list[0] && list[0].id };
});
check('saving a version stores one entry', afterFirst.count === 1, JSON.stringify(afterFirst));
check('version keeps its label and layer count', afterFirst.label === 'نسخة أولى' && afterFirst.layers === baseLayers, JSON.stringify(afterFirst));
check('version list renders in the sheet', await page.evaluate(() => document.querySelectorAll('#ver-list li').length === 1));

// change the document, then save a second version
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.addLayer('raster', { name: 'Extra' });
  store.addLayer('raster', { name: 'Extra2' });
  store.commit('two-more-layers');
});
await wait(300);
const changedLayers = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.evaluate(() => window.__pixexls.store.createVersion('بعد الإضافة'));
await wait(600);
const afterSecond = await page.evaluate(async () => (await window.__pixexls.store.listVersions()).map((v) => ({ id: v.id, label: v.label, layers: v.layers })));
check('second version is listed newest first', afterSecond.length === 2 && afterSecond[0].label === 'بعد الإضافة', JSON.stringify(afterSecond));
check('the two versions differ in layer count', afterSecond[0].layers !== afterSecond[1].layers, JSON.stringify(afterSecond.map((v) => v.layers)));
await page.evaluate(() => window.__pixexls.ui.openSheet('versions'));
await wait(600);
await page.screenshot({ path: `${SHOTS}/131-versions-list.png` });

// restore the older version through the sheet button
const firstId = afterSecond[1].id;
await page.evaluate((id) => document.querySelector(`[data-restore="${id}"]`).click(), firstId);
await wait(1200);
const restored = await page.evaluate(() => ({
  layers: window.__pixexls.store.doc.layers.length,
  names: window.__pixexls.store.doc.layers.map((l) => l.name)
}));
check('restore brings the document back to the saved layer count', restored.layers === baseLayers, `${changedLayers} → ${restored.layers}`);
check('restored document drops the layers added later', !restored.names.includes('Extra2'), JSON.stringify(restored.names));
const restoredPixels = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(500, 400, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
});
check('restored document still paints its content', restoredPixels[3] > 40, JSON.stringify(restoredPixels));

// versions survive a reload
await page.reload({ waitUntil: 'networkidle2' });
await wait(1400);
const afterReload = await page.evaluate(async () => (await window.__pixexls.store.listVersions()).length);
check('versions persist across a reload', afterReload === 2, `${afterReload} versions`);

// delete one
await page.evaluate(() => window.__pixexls.ui.openSheet('versions'));
await wait(600);
await page.evaluate(() => document.querySelector('[data-del]').click());
await wait(700);
const afterDelete = await page.evaluate(async () => (await window.__pixexls.store.listVersions()).length);
check('deleting a version removes it', afterDelete === 1, `${afterDelete} versions`);

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
