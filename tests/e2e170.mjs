// Page range feedback E2E: the panel says out loud how many pages will come out, and warns when
// the range cannot be read instead of silently printing everything.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile170-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const info = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'الغلاف' }); s.addPage({ name: 'الخلفي' }); s.addPage({ name: 'شكر' });
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 800));
  const input = document.querySelector('#ex-page-range');
  const note = () => document.querySelector('#ex-range-info')?.textContent || '';
  const set = async (v) => {
    input.value = v;
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 250));
    return note();
  };
  const empty = note();
  const two = await set('2-3');
  const one = await set('4');
  const junk = await set('كلام');
  const back = await set('');
  return { pages: s.pageCount(), empty, two, one, junk, back };
});
check('المستند ٤ صفحات', info.pages === 4, String(info.pages));
check('من غير مدى بيقول كل الصفحات', /كل الصفحات/.test(info.empty) && /4/.test(info.empty), info.empty);
check('«2-3» بيقول ٢ من ٤', /2 من 4 صفحات/.test(info.two), info.two);
check('«4» بيقول ١ من ٤', /1 من 4/.test(info.one), info.one);
check('مدى مش مفهوم بيحذر بدل ما يسكت', /مش مفهوم/.test(info.junk), info.junk);
check('ومسح المدى بيرجّع «كل الصفحات»', /كل الصفحات/.test(info.back), info.back);

const single = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.deletePage(3); s.deletePage(2); s.deletePage(1);
  window.__pixexls.ui.closeSheet();
  await new Promise((r) => setTimeout(r, 200));
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  return { pages: s.pageCount(), hasRange: !!document.querySelector('#ex-page-range') };
});
check('بصفحة واحدة مفيش خانة مدى أصلاً', single.pages === 1 && single.hasRange === false, `${single.pages} صفحة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
