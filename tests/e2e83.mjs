import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8k E2E: the plugins panel — install, permission gate, run, undo, remove.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile83-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the menu opens the panel and it starts empty
await page.evaluate(() => { localStorage.removeItem('pixexls.plugins.v1'); localStorage.removeItem('pixexls.pluginGrants.v1'); });
await page.evaluate(() => window.__pixexls.ui.openSheet('plugins'));
await wait(400);
const empty = await page.evaluate(() => ({
  open: !document.getElementById('sheet').hidden,
  title: document.getElementById('sheet-title').textContent.trim(),
  hasInstall: !!document.getElementById('pl-install'),
  text: document.getElementById('sheet-body').textContent
}));
check('لوحة الإضافات بتفتح من القائمة', empty.open && empty.hasInstall, empty.title);
check('بتبدأ فاضية وبتقول كده', /مفيش إضافات/.test(empty.text), empty.text.slice(0, 40));

// 2. installing the ready example puts it in the list
await page.evaluate(() => document.getElementById('pl-sample').click());
await wait(500);
const installed = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-run]').length,
  stored: JSON.parse(localStorage.getItem('pixexls.plugins.v1') || '[]').map((p) => p.id),
  text: document.getElementById('sheet-body').textContent
}));
check('المثال الجاهز بيتثبت', installed.rows === 1 && installed.stored.includes('demo-scatter'), JSON.stringify(installed.stored));

// 3. running it asks for the write permission first
await page.evaluate(() => { window.__pixexls.store.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 80, h: 80, fill: '#00ff00' }); });
await page.evaluate(() => document.querySelector('[data-run]').click());
await wait(600);
const asked = await page.evaluate(() => ({
  ask: !document.getElementById('pl-ask').hidden,
  text: document.getElementById('pl-ask-text').textContent.trim(),
  log: document.getElementById('pl-log').textContent
}));
check('قبل التشغيل بتطلب الصلاحية صريح', asked.ask && /تعديل المستند/.test(asked.text), asked.text.slice(0, 40));
check('ومابتشتغلش قبل الموافقة', !/تم:/.test(asked.log), asked.log.slice(0, 40));

// 4. allowing runs it and the document really changes, in one undo step
const ran = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.map((l) => l.x);
  document.getElementById('pl-allow').click();
  await new Promise((r) => setTimeout(r, 2200));
  const after = store.doc.layers.map((l) => l.x);
  const changed = after.some((x, i) => x !== before[i]);
  store.undo();
  const undone = store.doc.layers.every((l, i) => l.x === before[i]);
  return { before, after, changed, undone, log: document.getElementById('pl-log').textContent, grants: JSON.parse(localStorage.getItem('pixexls.pluginGrants.v1') || '{}') };
});
check('بعد الموافقة الإضافة بتعدّل المستند فعلًا', ran.changed === true, JSON.stringify(ran.after));
check('التعديل بيترجع بخطوة تراجع واحدة', ran.undone === true, String(ran.undone));
check('الصلاحية بتتحفظ للإضافة', Array.isArray(ran.grants['demo-scatter']) && ran.grants['demo-scatter'].includes('doc:write'), JSON.stringify(ran.grants));
check('السجل بيحكي اللي حصل', /تم:|Done:/.test(ran.log), ran.log.slice(-60));

// 5. a plugin that loops is stopped by the timeout, and the panel says so
await page.evaluate(() => {
  localStorage.setItem('pixexls.plugins.v1', JSON.stringify([{ id: 'hang', name: 'hang', version: '1', permissions: [], code: 'while(true){}' }]));
  localStorage.setItem('pixexls.pluginGrants.v1', JSON.stringify({}));
  window.__pixexls.ui.openSheet('plugins');
});
await wait(400);
const hung = await page.evaluate(() => new Promise((res) => {
  document.querySelector('[data-run="hang"]').click();
  setTimeout(() => res({ log: document.getElementById('pl-log').textContent, alive: !!window.__pixexls.store.doc }), 6000);
}));
check('إضافة بتلف بلا نهاية بتتقفل والتطبيق عايش', /تايم أوت|timeout/.test(hung.log) && hung.alive, hung.log.slice(-50));

// 6. removing it takes it off the list
const removed = await page.evaluate(() => {
  document.querySelector('[data-del="hang"]').click();
  return { rows: document.querySelectorAll('[data-run]').length, stored: JSON.parse(localStorage.getItem('pixexls.plugins.v1') || '[]').length };
});
check('الحذف بيشيل الإضافة', removed.rows === 0 && removed.stored === 0, `${removed.rows}/${removed.stored}`);

// 7. junk text is refused instead of crashing
const junk = await page.evaluate(() => {
  window.__pixexls.ui.openSheet('plugins');
  return new Promise((res) => setTimeout(() => {
    document.getElementById('pl-code').value = 'not json at all';
    document.getElementById('pl-install').click();
    setTimeout(() => res({ log: document.getElementById('pl-log').textContent }), 300);
  }, 300));
});
check('نص مش JSON بيترفض برسالة', /مش JSON|Not valid/.test(junk.log), junk.log.slice(-40));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => window.__pixexls.ui.openSheet('plugins'));
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/890-plugins-panel.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
