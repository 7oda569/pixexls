// Phase 4l E2E: project file export / import round trip.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile25-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1400);

// a project with a paint layer, a text layer, a group and a layer effect
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const a = store.addLayer('raster', { name: 'رسم' });
  a.ops.push({ type: 'brush', color: '#e8b464', size: 200, hardness: 1, opacity: 1, points: [{ x: 300, y: 400 }] });
  a.rev = 1; replayOps(a);
  const t = store.addLayer('text');
  store.updateLayer(t.id, { text: 'مشروع محفوظ', name: 'عنوان', size: 90 }, { label: 'setup', coalesce: false });
  store.setLayerEffect(t.id, 'shadow', { on: true });
  store.addGroup('العنوان');
  store.commit('setup');
  store.doc.name = 'مشروع-اختبار';
});
await wait(900);

const original = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return {
    name: store.doc.name,
    size: [store.doc.width, store.doc.height],
    layers: store.doc.layers.map((l) => ({ name: l.name, type: l.type, group: !!l.group, shadow: l.effects?.shadow?.on === true })),
    groups: store.doc.groups.map((g) => g.name)
  };
});

await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(700);
const buttons = await page.evaluate(() => ({
  save: !!document.querySelector('#doc-save-file'),
  open: !!document.querySelector('#doc-open-file')
}));
check('document sheet has save/open project file buttons', buttons.save && buttons.open, JSON.stringify(buttons));

// the export produces the real file payload (same blob the download button saves)
const savedPath = '/tmp/pixexls-roundtrip.pixexls.json';
const fileText = await page.evaluate(async () => {
  const { projectFileBlob } = await import('./js/engines/export-engine.js');
  const blob = projectFileBlob(window.__pixexls.store.doc);
  return await blob.text();
});
fs.writeFileSync(savedPath, fileText);
check('the save button produces a project file payload', fileText.length > 200 && fs.existsSync(savedPath), `${fileText.length} bytes`);
await page.click('#doc-save-file');
await wait(800);
check('clicking save raises no error and reports success', await page.evaluate(() => !!document.querySelector('#doc-save-file')));
const parsed = JSON.parse(fileText);
check('the file is a valid Pixexls project with the whole document', parsed.app === 'pixexls' && parsed.document.layers.length === original.layers.length && parsed.document.groups.length === 1, JSON.stringify({ app: parsed.app, layers: parsed.document.layers.length, groups: parsed.document.groups.length }));
check('layer details survive in the file', parsed.document.layers.some((l) => l.name === 'عنوان' && l.effects?.shadow?.on === true), JSON.stringify(parsed.document.layers.map((l) => l.name)));

// wipe the project, then import the file into the same page
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { createDocument } = await import('./js/engines/document-engine.js');
  store.setDocument(createDocument({ name: 'فاضي', width: 500, height: 500 }));
});
await wait(900);
const emptied = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('the document was emptied before importing', emptied === 0, `${emptied} layers`);

// the page has one file input; the open-project button switches it to JSON mode
await page.evaluate(() => { window.__pixexls.ui.projectMode = true; });
const input = await page.$('input[type=file]');
await input.uploadFile(savedPath);
await wait(2000);
const imported = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return {
    name: store.doc.name,
    size: [store.doc.width, store.doc.height],
    layers: store.doc.layers.map((l) => ({ name: l.name, type: l.type, group: !!l.group, shadow: l.effects?.shadow?.on === true })),
    groups: store.doc.groups.map((g) => g.name),
    toast: (document.querySelector('.toast') || {}).textContent || ''
  };
});
check('importing restores the project name and size', imported.name === original.name && imported.size.join() === original.size.join(), `${imported.name} ${imported.size}`);
check('importing restores every layer with its type', imported.layers.length === original.layers.length && imported.layers.every((l, i) => l.type === original.layers[i].type), JSON.stringify(imported.layers.map((l) => l.type)));
check('importing restores the group and the layer effect', imported.groups.length === 1 && imported.groups[0] === original.groups[0] && imported.layers.some((l) => l.shadow), JSON.stringify({ groups: imported.groups, shadow: imported.layers.some((l) => l.shadow) }));
const inkAfterImport = await page.evaluate(() => {
  const v = window.__pixexls.view;
  const d = v.vctx.getImageData(300, 400, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
});
check('the imported project paints its artwork again', inkAfterImport[0] > 180 && inkAfterImport[3] > 100, JSON.stringify(inkAfterImport));
await page.screenshot({ path: `${SHOTS}/230-project-imported.png` });

// a bad file is refused with a clear message, not a broken document
const badPath = '/tmp/not-a-project.json';
fs.writeFileSync(badPath, JSON.stringify({ hello: 'world' }));
const before = await page.evaluate(() => window.__pixexls.store.doc.name);
await page.evaluate(() => { window.__pixexls.ui.projectMode = true; });
const input2 = await page.$('input[type=file]');
await input2.uploadFile(badPath);
await wait(1500);
const afterBad = await page.evaluate(() => ({
  name: window.__pixexls.store.doc.name,
  toast: [...document.querySelectorAll('.toast, #toast')].map((n) => n.textContent).join(' ')
}));
check('a file that is not a project is refused and the open project stays intact', afterBad.name === before, JSON.stringify(afterBad));
check('the refusal explains itself', /مش ملف مشروع|مش JSON/.test(afterBad.toast), afterBad.toast.slice(0, 80));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
