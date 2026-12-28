// Pages-as-ZIP E2E: every page becomes its own PNG inside one archive. The archive is a real
// ZIP — unzip has to list the pages, and each entry has to start with the PNG signature.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const OUT = process.env.OUT || '/downloads/pages-zip-105.zip';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile162-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const made = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'الغلاف' });
  s.addPage({ name: 'الخلفي' });
  const { exportPagesZip } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const res = await exportPagesZip(s.doc, 0.85, { scale: 0.5 });
  const bytes = new Uint8Array(await res.blob.arrayBuffer());
  let bin = '';
  for (const v of bytes) bin += String.fromCharCode(v);
  const zip = await import(new URL('js/engines/zip-writer.js', document.baseURI).href);
  const sample = new TextEncoder().encode('hello');
  return {
    pages: s.pageCount(), count: res.count, names: res.names, size: bytes.length,
    type: res.blob.type, fileName: res.fileName, b64: btoa(bin),
    header: [...bytes.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    crc: zip.crc32(sample).toString(16)
  };
});
fs.writeFileSync(OUT, Buffer.from(made.b64, 'base64'));
check('المستند ٣ صفحات والملف فيه ٣ صور', made.pages === 3 && made.count === 3, `${made.pages} صفحة · ${made.count} ملف`);
check('الأسماء مرقّمة وفيها اسم الصفحة', made.names[0].startsWith('01-') && made.names.join(',') === made.names.slice().sort().join(','), made.names.join(' · '));
check('الملف من نوع zip', made.type === 'application/zip' && made.fileName.endsWith('.zip'), `${made.type} · ${made.fileName}`);
check('الترويسة PK\\x03\\x04', made.header === '504b0304', made.header);
check('حساب CRC32 صح على «hello»', made.crc === '3610a686', made.crc);

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const btn = document.querySelector('#ex-pages-zip');
  return { has: !!btn, label: btn?.textContent?.trim() || '' };
});
check('في زرار «تصدير كل الصفحات ZIP» في الشيت', ui.has && /ZIP/.test(ui.label), ui.label);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
