// The history panel: every step with its name, and a click that puts the design back in that state
// (and can come forward again).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile215-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const steps = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const a = store.addLayer('shape', { shape: 'rect', name: 'واحد' });
  store.updateLayer(a.id, { x: 300 }, { label: 'layer-move', coalesce: false });
  store.addLayer('text', { name: 'اتنين', text: 'نص' });
  window.__pixexls.ui.openSheet('history');
  return store.historyList().map((s) => `${s.index}:${s.label}`);
});
await wait(700);

const panel = await page.evaluate(() => ({
  rows: [...document.querySelectorAll('#hist-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
  active: document.querySelector('#hist-list .chip.on')?.textContent.trim() || ''
}));
check('اللوحة بتعرض كل خطوة باسمها', panel.rows.length >= 4 && panel.rows.some((r) => /إضافة طبقة/.test(r)) && panel.rows.some((r) => /تحريك طبقة/.test(r)),
  panel.rows.join(' | ').slice(0, 90));
check('وخطوة البداية موجودة', panel.rows.some((r) => /البداية/.test(r)), panel.rows.slice(-1)[0] || '');
check('والخطوة الحالية معلّمة', /إنت هنا/.test(panel.active), panel.active);

// jump back to the step before the text layer existed
const before = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
const jumped = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#hist-list li')];
  const target = rows.find((li) => /تحريك طبقة/.test(li.textContent.replace(/\s+/g, ' ')));
  target.querySelector('[data-hist]').click();
  return true;
});
await wait(700);
const after = await page.evaluate(() => ({
  layers: window.__pixexls.store.doc.layers.length,
  index: window.__pixexls.store.historyState(),
  sheetOpen: !!document.querySelector('#hist-list')
}));
check('الرجوع لخطوة قديمة بيرجّع الحالة', before === 2 && after.layers === 1, `${before} → ${after.layers} طبقة`);
check('واللوحة بتفضل مفتوحة بعد الرجوع', after.sheetOpen === true, String(after.sheetOpen));

// and forward again
const forward = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#hist-list li')];
  const text = (li) => li.textContent.replace(/\s+/g, ' ').trim();
  // row 5 is the newest step (the panel lists newest first)
  const target = rows.find((li) => /^5 /.test(text(li)));
  if (!target) return null;
  target.querySelector('[data-hist]').click();
  return true;
});
await wait(700);
const back = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('والرجوع لقدام شغال كمان', forward === true && back === 2, `${back} طبقة`);

// the panel labels stay honest: an unknown label shows its key, not an invented name
const unknown = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.commit('some-new-label', { coalesce: false });
  window.__pixexls.ui.openSheet('history');
  return [...document.querySelectorAll('#hist-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
});
check('الخطوة اللي مالهاش ترجمة بتظهر بمفتاحها', unknown.some((r) => /some-new-label/.test(r)), unknown[0] || '');

// jumping to a step out of range does nothing
const bad = await page.evaluate(() => window.__pixexls.store.jumpToHistory(999));
check('خطوة مش موجودة بترجع false', bad === false, String(bad));

await page.evaluate(() => window.__pixexls.ui.openSheet('history'));
await wait(500);
await page.screenshot({ path: '/downloads/history-panel-215.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
