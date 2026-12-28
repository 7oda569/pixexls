// Paste-into-page E2E: with a page picked in the dropdown the copied layer lands on that page
// while the user stays where they are — the current page keeps its own layers untouched.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile161-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const store = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  localStorage.removeItem('pixexls.layerClipboard');
  s.layerClipboard = null;
  const logo = s.addLayer('text');
  s.updateLayer(logo.id, { name: 'اللوجو' }, { coalesce: false });
  s.copyLayersToClipboard([logo.id]);
  s.addPage();
  s.switchPage(0);
  return { copied: !!s.readLayerClipboard(), active: s.doc.activePage, pages: s.pageCount() };
});
check('اتعمل نسخ لطبقة وفيه صفحتين', store.copied && store.pages === 2, `${store.pages} صفحة`);

const crossPage = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const pageOneBefore = s.doc.layers.length;
  const pageTwoBefore = (s.doc.pages[1].layers || []).length;
  const res = s.pasteLayersIntoPage(1);
  const pageOneAfter = s.doc.layers.length;
  const pageTwoAfter = (s.doc.pages[1].layers || []).length;
  const activeAfter = s.doc.activePage;
  const names = (s.doc.pages[1].layers || []).map((l) => l.name);
  // going to page 2 must show it there, then back to page 1 untouched
  s.switchPage(1);
  const seenOnPageTwo = s.doc.layers.map((l) => l.name);
  s.switchPage(0);
  const backOnPageOne = s.doc.layers.map((l) => l.name);
  return { ok: res.ok, pageOneBefore, pageOneAfter, pageTwoBefore, pageTwoAfter, activeAfter, names, seenOnPageTwo, backOnPageOne };
});
check('اللصق في صفحة تانية نجح', crossPage.ok && crossPage.pageTwoAfter === crossPage.pageTwoBefore + 1, `${crossPage.pageTwoBefore} → ${crossPage.pageTwoAfter}`);
check('الصفحة الحالية ما اتغيّرتش', crossPage.pageOneAfter === crossPage.pageOneBefore, `${crossPage.pageOneBefore} → ${crossPage.pageOneAfter}`);
check('وإنت لسه في نفس الصفحة', crossPage.activeAfter === 0, String(crossPage.activeAfter));
check('الطبقة ظاهرة في الصفحة ٢ فعلاً', crossPage.seenOnPageTwo.includes('اللوجو'), crossPage.seenOnPageTwo.join(','));
check('والصفحة ١ رجعت زي ما هي', crossPage.backOnPageOne.length === crossPage.pageOneBefore, crossPage.backOnPageOne.join(','));

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const sel = document.querySelector('#layer-paste-page');
  const btn = document.querySelector('#layer-paste');
  if (!sel || !btn) return { hasSelect: false };
  const options = [...sel.options].map((o) => o.value);
  const before = (s.doc.pages[1].layers || []).length;
  sel.value = '1';
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  const after = (s.doc.pages[1].layers || []).length;
  const stillPage = s.doc.activePage;
  const pageOneLayers = s.doc.layers.length;
  return { hasSelect: true, options, before, after, stillPage, pageOneLayers, label: sel.options[sel.selectedIndex]?.textContent?.trim() || '' };
});
check('فيه اختيار صفحة جنب زرار اللصق', ui.hasSelect && ui.options.join(',') === '0,1', ui.options?.join(','));
check('الاختيار بيلصق في الصفحة المختارة', ui.after === ui.before + 1, `${ui.before} → ${ui.after}`);
check('والصفحة الحالية فضلت هي', ui.stillPage === 0 && ui.pageOneLayers >= 1, `صفحة ${ui.stillPage} · ${ui.pageOneLayers} طبقة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
