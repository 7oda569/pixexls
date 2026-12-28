import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4c E2E: layer groups (folders that hide, fold and move layers together).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile16-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1200);

// two painted layers: gold (bottom) and blue (top)
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  const a = store.active;
  a.name = 'Gold';
  a.ops.push({ type: 'brush', color: '#e8b464', size: 150, hardness: 1, opacity: 1, points: [{ x: 200, y: 350 }, { x: 800, y: 350 }] });
  a.rev = 1; replayOps(a);
  const b = store.addLayer('raster', { name: 'Blue' });
  b.ops.push({ type: 'brush', color: '#2b6cb0', size: 150, hardness: 1, opacity: 1, points: [{ x: 200, y: 750 }, { x: 800, y: 750 }] });
  b.rev = 1; replayOps(b);
  store.commit('two-layers');
});
await wait(400);

const px = (x, y) => page.evaluate(([x, y]) => {
  const d = window.__pixexls.view.vctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}, [x, y]);

const beforeGold = await px(500, 350);
const beforeBlue = await px(500, 750);
check('both layers render before grouping', beforeGold[0] > 180 && beforeBlue[2] > 120, `${beforeGold} / ${beforeBlue}`);

// create a group around the active (Blue) layer from the panel
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
check('layers panel offers a new-group button', await page.evaluate(() => !!document.querySelector('#layer-group-new')));
await page.click('#layer-group-new');
await wait(700);
const afterCreate = await page.evaluate(() => {
  const doc = window.__pixexls.store.doc;
  const g = doc.groups[0];
  const members = doc.layers.filter((l) => l.group === (g && g.id)).map((l) => l.name);
  return { groups: doc.groups.length, name: g && g.name, members,
    headers: document.querySelectorAll('.layer-group').length,
    children: document.querySelectorAll('.layer-item.in-group').length };
});
check('new group is created and takes the active layer', afterCreate.groups === 1 && afterCreate.members.join() === 'Blue', JSON.stringify(afterCreate));
check('group header and its child row render in the panel', afterCreate.headers === 1 && afterCreate.children === 1, JSON.stringify(afterCreate));

// move the second layer into the group with the group picker
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const gold = store.doc.layers.find((l) => l.name === 'Gold');
  store.setActiveLayer(gold.id);
});
await wait(300);
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
const groupValue = await page.evaluate(() => {
  const sel = document.querySelector('#layer-group');
  return sel ? sel.options[1].value : null;
});
await page.select('#layer-group', groupValue);
await wait(700);
const twoMembers = await page.evaluate(() => {
  const doc = window.__pixexls.store.doc;
  return { count: doc.layers.filter((l) => l.group === doc.groups[0].id).length,
    children: document.querySelectorAll('.layer-item.in-group').length,
    label: (document.querySelector('.layer-group .layer-sub') || {}).textContent || '' };
});
check('moving a layer into the group adds it to the folder', twoMembers.count === 2 && twoMembers.children === 2, JSON.stringify(twoMembers));
check('folder header shows its layer count', /2/.test(twoMembers.label), twoMembers.label);
await page.screenshot({ path: `${SHOTS}/142-group-expanded.png` });

// hiding the group hides its layers on the canvas
await page.evaluate(() => {
  const g = window.__pixexls.store.doc.groups[0];
  document.querySelector(`.layer-group[data-gid="${g.id}"] [data-gact="visible"]`).click();
});
await wait(700);
const hidden = { gold: await px(500, 350), blue: await px(500, 750) };
const stillVisibleFlags = await page.evaluate(() => window.__pixexls.store.doc.layers.every((l) => l.visible === true));
check('hiding a group hides every layer inside it', hidden.gold[3] < 20 && hidden.blue[3] < 20, JSON.stringify(hidden));
check('layer visibility flags are untouched by the group', stillVisibleFlags);
await page.screenshot({ path: `${SHOTS}/140-group-hidden.png` });

// showing it again brings the artwork back
await page.evaluate(() => {
  const g = window.__pixexls.store.doc.groups[0];
  document.querySelector(`.layer-group[data-gid="${g.id}"] [data-gact="visible"]`).click();
});
await wait(700);
const shown = { gold: await px(500, 350), blue: await px(500, 750) };
check('showing the group brings the layers back', shown.gold[0] > 180 && shown.blue[2] > 120, JSON.stringify(shown));

// collapse folds the children away but keeps the folder row
await page.evaluate(() => {
  const g = window.__pixexls.store.doc.groups[0];
  document.querySelector(`.layer-group[data-gid="${g.id}"] [data-gact="collapse"]`).click();
});
await wait(600);
const collapsed = await page.evaluate(() => ({
  children: document.querySelectorAll('.layer-item.in-group').length,
  headers: document.querySelectorAll('.layer-group').length,
  flag: window.__pixexls.store.doc.groups[0].collapsed
}));
check('collapsing folds the children into the folder row', collapsed.children === 0 && collapsed.headers === 1 && collapsed.flag === true, JSON.stringify(collapsed));
await page.screenshot({ path: `${SHOTS}/141-group-collapsed.png` });
await page.evaluate(() => {
  const g = window.__pixexls.store.doc.groups[0];
  document.querySelector(`.layer-group[data-gid="${g.id}"] [data-gact="collapse"]`).click();
});
await wait(600);
check('expanding shows the children again', await page.evaluate(() => document.querySelectorAll('.layer-item.in-group').length === 2));

// rename the group
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const blue = store.doc.layers.find((l) => l.name === 'Blue');
  store.setActiveLayer(blue.id);
});
await wait(300);
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
await page.evaluate(() => {
  const input = document.querySelector('#group-rename');
  input.value = 'الخلفية';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(600);
const renamed = await page.evaluate(() => ({
  name: window.__pixexls.store.doc.groups[0].name,
  header: (document.querySelector('.layer-group .layer-name') || {}).textContent || ''
}));
check('renaming the group updates model and header', renamed.name === 'الخلفية' && renamed.header === 'الخلفية', JSON.stringify(renamed));

// the group survives a reload
await page.reload({ waitUntil: 'networkidle2' });
await wait(1500);
const afterReload = await page.evaluate(() => {
  const doc = window.__pixexls.store.doc;
  return { groups: doc.groups.length, name: doc.groups[0] && doc.groups[0].name,
    members: doc.layers.filter((l) => l.group === (doc.groups[0] && doc.groups[0].id)).length };
});
check('the group and its members persist across a reload', afterReload.groups === 1 && afterReload.name === 'الخلفية' && afterReload.members === 2, JSON.stringify(afterReload));

// ungrouping keeps the artwork
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
const layersBeforeUngroup = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.evaluate(() => document.querySelector('.layer-group [data-gact="del"]').click());
await wait(700);
const ungrouped = await page.evaluate(() => ({
  groups: window.__pixexls.store.doc.groups.length,
  layers: window.__pixexls.store.doc.layers.length,
  orphans: window.__pixexls.store.doc.layers.filter((l) => l.group).length,
  hidden: window.__pixexls.store.doc.layers.filter((l) => l.groupHidden).length
}));
check('ungrouping removes the folder but keeps every layer', ungrouped.groups === 0 && ungrouped.layers === layersBeforeUngroup && ungrouped.orphans === 0 && ungrouped.hidden === 0, JSON.stringify(ungrouped));
const afterUngroupPixels = await px(500, 750);
check('artwork still renders after ungrouping', afterUngroupPixels[2] > 120, JSON.stringify(afterUngroupPixels));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
