import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7b E2E: Ctrl+D duplicates the layer, Delete/Backspace removes it (with
// undo), and shortcuts never fire while the user is typing in a field.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile69-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 200, y: 200, w: 200, h: 200, fill: '#22d3ee' }, { coalesce: false });
  store.doc.activeLayerId = s.id;
  document.body.focus();
  return { layers: store.doc.layers.length, id: s.id, name: store.active.name };
});
const state = async () => page.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.length, active: window.__pixexls.store.active?.name || null }));

// Ctrl+D duplicates
await page.keyboard.down('Control');
await page.keyboard.press('d');
await page.keyboard.up('Control');
await wait(500);
const dup = await state();
check('Ctrl+D بيكرر الطبقة', dup.layers === setup.layers + 1, `${setup.layers} → ${dup.layers}`);
check('النسخة بتبقى محددة', dup.active && dup.active !== setup.name, dup.active || 'none');

// Delete removes the selected layer, undo brings it back
await page.keyboard.press('Delete');
await wait(400);
const del = await state();
check('Delete بيحذف الطبقة المحددة', del.layers === dup.layers - 1, `${dup.layers} → ${del.layers}`);
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(500);
const undo = await state();
check('Ctrl+Z بيرجّع الطبقة', undo.layers === dup.layers, `${del.layers} → ${undo.layers}`);

// Backspace works too
await page.keyboard.press('Backspace');
await wait(400);
const back = await state();
check('Backspace بيحذف كمان', back.layers === undo.layers - 1, `${undo.layers} → ${back.layers}`);
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(400);

// typing in the document-name field must not trigger shortcuts
const typed = await page.evaluate(async () => {
  const input = document.getElementById('doc-name');
  const { store } = window.__pixexls;
  input.focus();
  input.value = 'اسم تجريبي';
  const before = { layers: store.doc.layers.length, name: store.doc.name };
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return { before };
});
await page.keyboard.press('Backspace');
await wait(200);
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(400);
const afterTyping = await page.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.length, name: window.__pixexls.store.doc.name, active: document.activeElement?.id || '' }));
check('الكتابة في خانة الاسم مش بتحذف طبقة', afterTyping.layers === typed.before.layers, `${typed.before.layers} → ${afterTyping.layers}`);
check('الكتابة في خانة الاسم مش بتعمل Undo للمستند', afterTyping.name !== typed.before.name || afterTyping.layers === typed.before.layers, `name=${afterTyping.name}`);

// with nothing selected, Delete/duplicate do nothing but toast
const idle = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.activeLayerId = null;
  document.body.focus();
  await new Promise((r) => setTimeout(r, 150));
  return store.doc.layers.length;
});
await page.keyboard.press('Delete');
await wait(300);
const idleAfter = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('من غير تحديد Delete مش بيعمل حاجة', idle === idleAfter, `${idle} → ${idleAfter}`);

// duplicating a raster layer (even an empty one) must not break rendering
const raster = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const r = store.addLayer('raster');
  store.doc.activeLayerId = r.id;
  await new Promise((res) => setTimeout(res, 200));
  const before = store.doc.layers.length;
  store.duplicateLayerById(r.id);
  await new Promise((res) => setTimeout(res, 500));
  return { before, after: store.doc.layers.length, errors: 0 };
});
check('تكرار طبقة نقطية مش بيكسر الرسم', raster.after === raster.before + 1 && errors.length === 0, `${raster.before} → ${raster.after} · errors=${errors.length}`);

// the sheet lists the new bindings
await page.evaluate(() => window.__pixexls.ui.openSheet('shortcuts'));
await wait(600);
const rows = await page.evaluate(() => [...document.querySelectorAll('[data-row]')].map((li) => ({ id: li.dataset.row, kbd: li.querySelector('.kbd')?.textContent.trim() })));
const dupRow = rows.find((r) => r.id === 'duplicateLayer');
const delRow = rows.find((r) => r.id === 'deleteLayer');
check('شيت الاختصارات فيه Ctrl+D و Delete', dupRow?.kbd === 'Ctrl + D' && delRow?.kbd === 'Delete', `${dupRow?.kbd} · ${delRow?.kbd}`);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/740-dup-delete.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
