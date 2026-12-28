// Print-pack ZIP E2E: one archive with the page images plus a print-ready PDF of the same pages,
// and the page range / watermark follow through into the PDF.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const OUT = process.env.OUT || '/downloads/print-pack-110.zip';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile167-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const pack = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'الغلاف' });
  s.addPage({ name: 'الخلفي' });
  const { exportPagesZip } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const withPdf = await exportPagesZip(s.doc, 0.8, { scale: 0.5, includePdf: true });
  const noPdf = await exportPagesZip(s.doc, 0.8, { scale: 0.5 });
  const ranged = await exportPagesZip(s.doc, 0.8, { scale: 0.5, includePdf: true, pageRange: '2-3' });
  const marked = await exportPagesZip(s.doc, 0.8, { scale: 0.5, includePdf: true, watermark: { text: 'مسودة' } });
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  const textOf = async (blob) => new TextDecoder('latin1').decode(await bytes(blob));
  const pdfPages = async (blob) => ((await textOf(blob)).match(/\/Type \/Page /g) || []).length;
  const first = new Uint8Array(await withPdf.blob.arrayBuffer());
  return {
    countWithPdf: withPdf.count, names: withPdf.names,
    countNoPdf: noPdf.count, noPdfHasPdf: noPdf.names.some((n) => n.endsWith('.pdf')),
    rangedCount: ranged.count, rangedNames: ranged.names,
    markedSize: marked.blob.size, plainSize: withPdf.blob.size,
    b64: btoa([...first].map((b) => String.fromCharCode(b)).join('')),
    size: first.length
  };
});
fs.writeFileSync(OUT, Buffer.from(pack.b64, 'base64'));
check('الأرشيف فيه صور الصفحات + PDF', pack.names.length === 4 && pack.names.some((n) => n.endsWith('.pdf')), pack.names.join(' · '));
check('والعدد المعلن للصور بس', pack.countWithPdf === 3, String(pack.countWithPdf));
check('من غير الاختيار: مفيش PDF', pack.noPdfHasPdf === false && pack.countNoPdf === 3, pack.names.join(','));
check('المدى بيتطبق على الصور والـPDF', pack.rangedCount === 2 && pack.rangedNames.length === 3 && pack.rangedNames.some((n) => n.endsWith('.pdf')), pack.rangedNames.join(' · '));
check('العلامة المائية بتغيّر الأرشيف', pack.markedSize !== pack.plainSize, `${pack.plainSize} → ${pack.markedSize} بايت`);

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const box = document.querySelector('#ex-zip-pdf');
  if (!box) return { has: false };
  box.checked = true;
  box.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 200));
  const opts = window.__pixexls.ui.exportOpts || {};
  return { has: true, zipPdf: !!opts.zipPdf };
});
check('في اختيار «ضيف PDF جوّا الأرشيف»', ui.has === true, '');
check('والاختيار بيوصل لخيارات التصدير', ui.zipPdf === true, String(ui.zipPdf));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
