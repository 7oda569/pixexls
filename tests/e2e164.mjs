// ZIP page range E2E: the range typed in the export panel means the same thing for the ZIP as
// for the PDF, and the numbers in the file names stay the real page numbers.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const OUT = process.env.OUT || '/downloads/pages-zip-range-107.zip';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile164-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const runs = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'الغلاف' });
  s.addPage({ name: 'الخلفي' });
  const { exportPagesZip } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const two = await exportPagesZip(s.doc, 0.8, { scale: 0.5, pageRange: '2-3' });
  const one = await exportPagesZip(s.doc, 0.8, { scale: 0.5, pageRange: '3' });
  const all = await exportPagesZip(s.doc, 0.8, { scale: 0.5 });
  const junk = await exportPagesZip(s.doc, 0.8, { scale: 0.5, pageRange: 'abc' });
  const bytes = new Uint8Array(await two.blob.arrayBuffer());
  let bin = ''; for (const v of bytes) bin += String.fromCharCode(v);
  return {
    pages: s.pageCount(),
    twoNames: two.names, twoCount: two.count,
    oneNames: one.names, oneCount: one.count, allCount: all.count, junkCount: junk.count,
    b64: btoa(bin), size: bytes.length
  };
});
fs.writeFileSync(OUT, Buffer.from(runs.b64, 'base64'));
check('المستند ٣ صفحات', runs.pages === 3, String(runs.pages));
check('مدى «2-3» بيطلّع صورتين', runs.twoCount === 2, `${runs.twoCount} صورة`);
check('وأسماءهم بأرقام الصفحات الحقيقية', runs.twoNames[0].startsWith('02-') && runs.twoNames[1].startsWith('03-'), runs.twoNames.join(' · '));
check('«3» بيطلّع الصفحة التالتة بس', runs.oneCount === 1 && runs.oneNames[0].startsWith('03-'), runs.oneNames.join(' · '));
check('من غير مدى: كل الصفحات', runs.allCount === 3, String(runs.allCount));
check('مدى مش مفهوم: كل الصفحات', runs.junkCount === 3, String(runs.junkCount));

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const btn = document.querySelector('#ex-pages-zip');
  const label = btn?.textContent?.trim() || '';
  const range = document.querySelector('#ex-page-range');
  if (range) { range.value = '2-3'; range.dispatchEvent(new Event('input')); }
  await new Promise((r) => setTimeout(r, 200));
  const opts = window.__pixexls.ui.exportOpts || {};
  return { has: !!btn, label, optRange: opts.pageRange };
});
check('الزرار بيقول إنه بيحترم المدى', panel.has && /المدى/.test(panel.label), panel.label);
check('والمدى المكتوب في الشيت بيوصل للتصدير', panel.optRange === '2-3', String(panel.optRange));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
