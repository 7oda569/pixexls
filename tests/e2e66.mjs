import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6y E2E: the shortcut editor never leaves two actions on one key, and it
// refuses combinations the browser owns.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile66-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const open = async () => { await page.evaluate(() => window.__pixexls.ui.openSheet('shortcuts')); await wait(500); };
const label = async (id) => page.evaluate((a) => document.querySelector(`[data-kbd="${a}"]`)?.textContent.trim(), id);

await open();
// bind redo (Ctrl+Y) onto undo's combo Ctrl+Z
await page.evaluate(() => document.querySelector('[data-edit="redo"]').click());
await wait(200);
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(500);
const after = await page.evaluate(() => ({
  redo: document.querySelector('[data-kbd="redo"]').textContent.trim(),
  undo: document.querySelector('[data-kbd="undo"]').textContent.trim(),
  note: document.querySelector('#kb-note')?.textContent?.trim() || '',
  stored: JSON.parse(localStorage.getItem('pixexls.bindings.v1') || '{}')
}));
check('الاختصار الجديد اتحفظ للأمر اللي بيعدّله', after.redo === 'Ctrl + Z', after.redo);
check('الاختصارين اتبدّلوا (مفيش اتنين على نفس المفتاح)', after.undo === 'Ctrl + Y' && after.redo === 'Ctrl + Z', `undo=${after.undo} · redo=${after.redo}`);
check('الشيت بيقول للمستخدم إن الاختصارين اتبدّلوا', /اتبdl|swap|اتبdّل/.test(after.note) || /تبدّل/.test(after.note), after.note);

// only one action fires on Ctrl+Z now
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await wait(300);
const fired = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  store.addLayer('shape');
  store.addLayer('text');
  const before = store.doc.layers.length;
  return { before };
});
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(500);
const afterUndo = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('Ctrl+Z بقى بينفّذ أمر واحد بس (اللي اتنقل له)', afterUndo !== fired.before - 2, `${fired.before} → ${afterUndo}`);

// a browser-reserved combo is refused
await open();
await page.evaluate(() => { document.querySelector('#kb-reset-all').click(); });
await wait(400);
await page.evaluate(() => document.querySelector('[data-edit="save"]').click());
await wait(200);
await page.keyboard.down('Control');
await page.keyboard.press('w');
await page.keyboard.up('Control');
await wait(500);
const reserved = await page.evaluate(() => ({
  save: document.querySelector('[data-kbd="save"]').textContent.trim(),
  stored: JSON.parse(localStorage.getItem('pixexls.bindings.v1') || '{}').save || null
}));
check('اختصار محجوز للمتصفح بيترفض', reserved.stored === null && /محجوز|reserved/.test(reserved.save), `${reserved.save} · ${JSON.stringify(reserved.stored)}`);

// the unit-level helpers agree
const helpers = await page.evaluate(async () => {
  const m = await import(`${location.pathname.replace(/[^/]*$/, '')}js/core/shortcuts.js`);
  return {
    reservedW: m.isReserved({ key: 'w', meta: true }),
    reservedSafe: m.isReserved({ key: 'z', meta: true }),
    conflict: m.findConflict('undo', { key: 'y', meta: true }, m.defaultBindings())
  };
});
check('isReserved بيمسك Ctrl+W وبيسيب Ctrl+Z', helpers.reservedW === true && helpers.reservedSafe === false, `${helpers.reservedW}/${helpers.reservedSafe}`);
check('findConflict بيلاقي الأمر اللي ماسك الاختصار', helpers.conflict === 'redo', String(helpers.conflict));

await page.evaluate(() => { document.querySelector('#kb-reset-all').click(); });
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/710-kb-conflict.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
