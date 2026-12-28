// Bulk lock/hide E2E: one click locks, unlocks, hides or shows every layer, it is a single undo
// step, and clicking again on an unchanged state says so instead of pretending it did something.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile176-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const bulk = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addLayer('text');
  s.addLayer('shape');
  const total = s.doc.layers.length;
  const lockedAll = s.setAllLayersFlag('locked', true);
  const allLocked = s.doc.layers.every((l) => l.locked);
  const again = s.setAllLayersFlag('locked', true);
  const unlocked = s.setAllLayersFlag('locked', false);
  const noneLocked = s.doc.layers.every((l) => !l.locked);
  const hidden = s.setAllLayersFlag('visible', false);
  const allHidden = s.doc.layers.every((l) => !l.visible);
  s.undo();
  const afterUndo = s.doc.layers.every((l) => l.visible);
  const bad = s.setAllLayersFlag('nope', true);
  return {
    total, lockedCount: lockedAll.changed, allLocked, againChanged: again.changed,
    unlockedCount: unlocked.changed, noneLocked, hiddenCount: hidden.changed, allHidden, afterUndo,
    badReason: bad.reason
  };
});
check('الاقفال شمل كل الطبقات', bulk.allLocked === true && bulk.lockedCount === bulk.total, `${bulk.lockedCount}/${bulk.total}`);
check('الضغط تاني من غير تغيير بيقول مفيش تغيير', bulk.againChanged === 0, String(bulk.againChanged));
check('شيل القفل رجّع الكل مفتوح', bulk.noneLocked === true && bulk.unlockedCount === bulk.total, `${bulk.unlockedCount}/${bulk.total}`);
check('اخفي الكل خبّى كل الطبقات', bulk.allHidden === true && bulk.hiddenCount === bulk.total, `${bulk.hiddenCount}/${bulk.total}`);
check('التراجع رجّع الرؤية في خطوة واحدة', bulk.afterUndo === true, String(bulk.afterUndo));
check('علم غلط بيرفض بوضوح', bulk.badReason === 'badFlag', bulk.badReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const ids = ['#layers-lock-all', '#layers-unlock-all', '#layers-hide-all', '#layers-show-all'];
  const present = ids.map((id) => !!document.querySelector(id));
  document.querySelector('#layers-lock-all').click();
  await new Promise((r) => setTimeout(r, 250));
  const lockedAfterClick = s.doc.layers.every((l) => l.locked);
  document.querySelector('#layers-show-all').click();
  await new Promise((r) => setTimeout(r, 250));
  const visibleAfterClick = s.doc.layers.every((l) => l.visible);
  return { present, lockedAfterClick, visibleAfterClick };
});
check('الأربع أزرار موجودين في الشيت', ui.present.every(Boolean), ui.present.join(','));
check('زرار القفل من الشيت بيقفل الكل', ui.lockedAfterClick === true, '');
check('وزرار الإظهار بيرجّع الكل ظاهر', ui.visibleAfterClick === true, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
