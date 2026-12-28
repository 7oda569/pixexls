// Page copy / reorder E2E: a copied page is a real deep copy — its layers keep their own ops
// arrays and canvases — and moving a page keeps the open page following the page you moved.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile165-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const copy = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // page 1: a text layer, a raster layer and a group holding the raster
  const t = s.addLayer('text');
  s.updateLayer(t.id, { name: 'عنوان', x: 30, y: 40 }, { coalesce: false });
  const r = s.addLayer('raster');
  s.updateLayer(r.id, { name: 'رسمة' }, { coalesce: false });
  const group = s.addGroup('مجموعة', { layerId: r.id });
  s.snapshotActivePage();
  const srcLayers = s.doc.pages[0].layers.map((l) => l.id);
  const srcOps = s.doc.pages[0].layers.map((l) => (l.ops || []).length);
  const out = s.duplicatePage(0);
  const pages = s.ensurePages();
  const copiedPage = pages[out.page];
  const sameIds = copiedPage.layers.some((l) => srcLayers.includes(l.id));
  // deep copy check: push an op into the copy and see whether the original moved with it
  const target = copiedPage.layers.find((l) => l.type === 'raster');
  const originalRaster = s.doc.pages[0].layers.find((l) => l.type === 'raster');
  const beforeOps = (originalRaster.ops || []).length;
  target.ops.push({ type: 'fill-region', points: [], color: '#ff0000', canvasW: target.w, canvasH: target.h });
  const afterOps = (originalRaster.ops || []).length;
  const sharesArray = target.ops === originalRaster.ops;
  return {
    ok: out.ok, pages: pages.length, at: out.page, name: copiedPage.name,
    copiedCount: copiedPage.layers.length, srcCount: s.doc.pages[0].layers.length,
    sameIds, beforeOps, afterOps, sharesArray,
    groupsCopied: (copiedPage.groups || []).length, srcGroups: (s.doc.pages[0].groups || []).length,
    groupIdsDiffer: (copiedPage.groups || []).every((g) => !(s.doc.pages[0].groups || []).some((o) => o.id === g.id)),
    active: s.doc.activePage, srcOps
  };
});
check('الصفحة اتنسخت', copy.ok && copy.pages === 2, `${copy.pages} صفحات`);
check('النسخة بعد الأصل مباشرة', copy.at === 1 && copy.active === 1, `صفحة ${copy.at} · المفتوحة ${copy.active}`);
check('كل الطبقات اتنقلت', copy.copiedCount === copy.srcCount && copy.copiedCount >= 2, `${copy.srcCount} → ${copy.copiedCount}`);
check('النسخة بأسماء جديدة (مش نفس الـids)', copy.sameIds === false, '');
check('مش بتشارك نفس مصفوفة العمليات', copy.sharesArray === false && copy.afterOps === copy.beforeOps, `ops الأصل ${copy.beforeOps} → ${copy.afterOps}`);
check('المجموعات اتنسخت بـids جديدة', copy.groupsCopied === copy.srcGroups && copy.groupIdsDiffer, `${copy.srcGroups} → ${copy.groupsCopied}`);
check('الاسم بيقول إنها نسخة', /نسخة/.test(copy.name), copy.name);

const order = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'صفحة تالتة' });
  s.renamePage(0, 'الغلاف');
  s.renamePage(1, 'نسخة الغلاف');
  s.switchPage(1);
  const before = s.ensurePages().map((p) => p.name);
  const down = s.movePage(1, 1);
  const afterDown = s.ensurePages().map((p) => p.name);
  const activeAfter = s.doc.activePage;
  const up = s.movePage(2, -1);
  const afterUp = s.ensurePages().map((p) => p.name);
  const bad = s.movePage(0, -1);
  return { before, afterDown, activeAfter, afterUp, upOk: up.ok, downOk: down.ok, badOk: bad.ok, badReason: bad.reason };
});
check('الترتيب اتغيّر بالنزول', order.downOk && order.afterDown.join(',') !== order.before.join(','), `${order.before.join(' → ')}`);
check('والصفحة المفتوحة اتبعت اللي اتحركت', order.activeAfter === 2, String(order.activeAfter));
check('والطلوع رجّعها لمكانها', order.upOk && order.afterUp.join(',') === order.before.join(','), order.afterUp.join(','));
check('الحركة بره الحدود بترفض بسبب واضح', order.badOk === false && order.badReason === 'noPage', order.badReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  window.__pixexls.ui.openSheet('pages');
  await new Promise((r) => setTimeout(r, 700));
  const rows = document.querySelectorAll('#pg-list .row');
  const before = s.pageCount();
  document.querySelector('[data-copy="0"]')?.click();
  await new Promise((r) => setTimeout(r, 300));
  const afterCopy = s.pageCount();
  const downBtn = document.querySelector('[data-down="0"]');
  const hasDown = !!downBtn;
  const hasUp = !!document.querySelector('[data-up="0"]');
  const upDisabledOnFirst = document.querySelector('[data-up="0"]')?.disabled;
  downBtn?.click();
  await new Promise((r) => setTimeout(r, 300));
  return { rows: rows.length, before, afterCopy, hasDown, hasUp, upDisabledOnFirst };
});
check('شيت الصفحات فيه أزرار نسخ/فوق/تحت', ui.hasDown && ui.hasUp && ui.upDisabledOnFirst === true, '');
check('زرار النسخ في الصف بيزوّد صفحة', ui.afterCopy === ui.before + 1, `${ui.before} → ${ui.afterCopy}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
