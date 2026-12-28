import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7c E2E: every path that copies layers through JSON must survive — paste,
// project load, templates, undo/redo. (A cloned canvas is a plain {} and used to
// crash the renderer.)
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile70-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. copy + paste a shape layer
const pasted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 150, y: 150, w: 240, h: 180, fill: '#f59e0b' }, { coalesce: false });
  store.doc.activeLayerId = s.id;
  store.selection.selectAll(store.doc);
  await new Promise((r) => setTimeout(r, 250));
  const copy = store.copySelection();
  const paste = store.pasteClipboard();
  await new Promise((r) => setTimeout(r, 700));
  return { copy: copy.ok, paste: paste.ok, layers: store.doc.layers.length };
});
check('نسخ ولصق التحديد بيشتغل', pasted.copy && pasted.paste && pasted.layers >= 2, JSON.stringify(pasted));
check('النسخ واللصق مابيكسرش الرسم', errors.length === 0, errors.join(' | '));

// 2. a project file with shape + text + raster round-trips and renders
const project = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const t = store.addLayer('text');
  store.updateLayer(t.id, { text: 'طبقة نص', size: 40, x: 60, y: 500 }, { coalesce: false });
  const blob = engine.projectFileBlob(store.doc);
  const text = await blob.text();
  const before = store.doc.layers.length;
  const r = await store.importProjectFile(text);
  await new Promise((res) => setTimeout(res, 800));
  return { ok: r.ok, before, after: store.doc.layers.length, types: store.doc.layers.map((l) => l.type) };
});
check('مشروع فيه شكل ونص بيرجع زي ما هو', project.ok && project.after === project.before, JSON.stringify(project.types));
check('تحميل المشروع مابيكسرش الرسم', errors.length === 0, errors.join(' | '));

// 3. templates load and render
const tpl = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { TEMPLATES } = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/templates.js`);
  const before = { name: store.doc.name, layers: store.doc.layers.length, ids: store.doc.layers.map((l) => l.id).join(',') };
  store.applyTemplate(TEMPLATES[0]);
  await new Promise((res) => setTimeout(res, 900));
  const after = { name: store.doc.name, layers: store.doc.layers.length, ids: store.doc.layers.map((l) => l.id).join(',') };
  return { before, after, count: TEMPLATES.length };
});
check('التحميل من القوالب بيغيّر المستند فعلًا', tpl.after.ids !== tpl.before.ids && tpl.after.layers > 0, `${tpl.before.layers} → ${tpl.after.layers} طبقة`);
check('القوالب مابتكسرش الرسم', errors.length === 0, errors.join(' | '));

// 4. undo/redo still work after all of it (loading a project resets history on
// purpose, so the check edits first and then undoes that edit)
const history = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  store.addLayer('shape');
  const added = store.doc.layers.length;
  const undoOk = store.undo();
  const afterUndo = store.doc.layers.length;
  const redoOk = store.redo();
  await new Promise((r) => setTimeout(r, 400));
  return { before, added, afterUndo, after: store.doc.layers.length, undoOk, redoOk };
});
check('التراجع والإعادة شغالين بعد كل ده', history.undoOk && history.redoOk && history.afterUndo === history.before && history.after === history.added, JSON.stringify(history));
check('مفيش أخطاء صفحة خالص', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/750-clone-paths.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
