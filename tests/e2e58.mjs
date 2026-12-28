import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6o E2E: the keyboard-shortcut editor — real rebinding, saved locally,
// old keys stop working and the new ones work.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile58-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const openSheet = async () => {
  await page.evaluate(() => { window.__pixexls.ui.openSheet('shortcuts'); });
  await wait(600);
};
await openSheet();
const rows = await page.evaluate(() => [...document.querySelectorAll('[data-row]')].map((li) => ({
  id: li.dataset.row,
  keys: li.querySelector('.kbd')?.textContent.trim(),
  hasEdit: !!li.querySelector('[data-edit]')
})));
// Every editable binding has a button; the arrow keys are listed as fixed.
const editable = rows.filter((r) => r.hasEdit);
const fixed = await page.evaluate(() => document.querySelectorAll('.kb-fixed').length);
check('كل اختصار قابل للتعديل ليه زر تعديل', editable.length === rows.length - fixed && editable.length >= 12 && fixed === 4, `${rows.length} صف · ${editable.length} قابل للتعديل · ${fixed} ثابت`);
check('الاختصارات الافتراضية معروضة صح', rows.find((r) => r.id === 'undo')?.keys === 'Ctrl + Z' && rows.find((r) => r.id === 'invert')?.keys === 'Ctrl + Shift + I', JSON.stringify(rows.slice(0, 3)));

// rebind undo to Ctrl+Alt+Z
await page.evaluate(() => document.querySelector('[data-edit="undo"]').click());
await wait(300);
const capturing = await page.evaluate(() => document.querySelector('[data-kbd="undo"]').className.includes('capturing'));
check('وضع الالتقاط بيشتغل (بيستنى الاختصار)', capturing, String(capturing));
await page.keyboard.down('Control');
await page.keyboard.down('Alt');
await page.keyboard.press('z');
await page.keyboard.up('Alt');
await page.keyboard.up('Control');
await wait(400);
const afterRebind = await page.evaluate(() => ({
  label: document.querySelector('[data-kbd="undo"]').textContent.trim(),
  stored: JSON.parse(localStorage.getItem('pixexls.bindings.v1') || '{}').undo || null,
  resetShown: !document.querySelector('[data-reset="undo"]').hidden
}));
check('الاختصار الجديد اتحفظ', afterRebind.label === 'Ctrl + Alt + Z' && afterRebind.stored?.key === 'z' && afterRebind.stored?.alt === true, JSON.stringify(afterRebind.stored));
check('زرار «افتراضي» بيظهر بعد التغيير', afterRebind.resetShown, String(afterRebind.resetShown));

await page.evaluate(() => window.__pixexls.ui.closeSheet());
await wait(400);

// the new binding really undoes, the old one does not
const layers = async () => page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.evaluate(() => window.__pixexls.store.addLayer('shape'));
await wait(300);
const before = await layers();
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(400);
const afterOld = await layers();
check('Ctrl+Z القديم بقى مش بيعمل حاجة', afterOld === before, `${before} → ${afterOld}`);
await page.keyboard.down('Control');
await page.keyboard.down('Alt');
await page.keyboard.press('z');
await page.keyboard.up('Alt');
await page.keyboard.up('Control');
await wait(500);
const afterNew = await layers();
check('Ctrl+Alt+Z الجديد بيتراجع فعلًا', afterNew === before - 1, `${afterOld} → ${afterNew}`);

// reset one row
await openSheet();
await page.evaluate(() => document.querySelector('[data-reset="undo"]').click());
await wait(400);
const reset = await page.evaluate(() => ({ label: document.querySelector('[data-kbd="undo"]').textContent.trim(), stored: JSON.parse(localStorage.getItem('pixexls.bindings.v1') || '{}').undo || null }));
check('الرجوع للافتراضي بيرجّع Ctrl+Z', reset.label === 'Ctrl + Z' && reset.stored === null, JSON.stringify(reset));

// a broken combo cannot be saved: lone modifier keys are ignored
await page.evaluate(() => document.querySelector('[data-edit="redo"]').click());
await wait(200);
await page.keyboard.down('Shift');
await page.keyboard.up('Shift');
await wait(300);
const loneMod = await page.evaluate(() => document.querySelector('[data-kbd="redo"]').className.includes('capturing'));
check('مفتاح لوحده مش بيتحفظ كاختصار', loneMod === true, String(loneMod));
await page.keyboard.press('Escape');
await wait(300);

// reset everything
await page.evaluate(() => document.querySelector('#kb-reset-all').click());
await wait(400);
const allReset = await page.evaluate(() => ({
  undo: document.querySelector('[data-kbd="undo"]').textContent.trim(),
  stored: localStorage.getItem('pixexls.bindings.v1')
}));
check('«رجّع كل الاختصارات» بينضّف الكل', allReset.undo === 'Ctrl + Z' && (allReset.stored === null || allReset.stored === '{}'), String(allReset.stored));

await page.evaluate(() => { window.__pixexls.ui.openSheet('shortcuts'); });
await wait(500);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/630-shortcut-editor.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
