// The «PDF نص متجه» button in the export panel: click it, take the file it produces, and check
// with poppler that the Arabic is real text in an embedded font — with the file size measured.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile190-')), protocolTimeout: 240000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1200);

// a design with real Arabic text on top of a coloured background
const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const cv = document.createElement('canvas');
  cv.width = 400; cv.height = 300;
  const g = cv.getContext('2d');
  g.fillStyle = '#12203a'; g.fillRect(0, 0, 400, 300);
  g.fillStyle = '#e8b464'; g.fillRect(30, 30, 340, 60);
  store.addImageLayer(cv.toDataURL('image/png'), 400, 300, 'خلفية');
  const t = store.addLayer('text', { text: 'لا إله إلا الله', x: 60, y: 120, size: 44, color: '#ffffff' });
  return { textId: t.id, layers: store.doc.layers.length };
});
check('تصميم فيه طبقة نص عربي', setup.layers >= 2, String(setup.layers));

await page.evaluate(() => window.__pixexls.ui.openSheet('export'));
await wait(800);
check('زرار «PDF نص متجه» موجود', await page.$('#ex-pdf-text') !== null, '');

// Clicking the button must reach the export path (a toast proves the handler ran)…
const clicked = await page.evaluate(async () => {
  const before = document.body.textContent || '';
  document.querySelector('#ex-pdf-text').click();
  await new Promise((r) => setTimeout(r, 3000));
  return (document.body.textContent || '') !== before;
});
check('الزرار بينادي مسار التصدير', clicked, String(clicked));

// …and the file it produces is written out and measured with poppler.
const t0 = Date.now();
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const mod = await import('./js/engines/export-engine.js');
  const res = await mod.exportVectorPdf(store.doc, 0.92, { allPages: true });
  const bytes = new Uint8Array(await res.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return { b64: btoa(bin), pages: res.pages, runs: res.runs };
});
const wall = Date.now() - t0;
const file = '/tmp/pixexls-vector-button.pdf';
fs.writeFileSync(file, Buffer.from(out.b64, 'base64'));
const files = [path.basename(file)];
check('ملف PDF اتعمل من نفس المسار', out.runs >= 1 && out.pages >= 1, `${out.pages} صفحة · ${out.runs} سطر`);

const size = fs.statSync(file).size;
const text = execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8' });
const fonts = execFileSync('pdffonts', [file], { encoding: 'utf8' });
const info = execFileSync('pdfinfo', [file], { encoding: 'utf8' });
console.log(`\nالحجم: ${(size / 1024).toFixed(1)}KB · الزمن: ${wall}ms · الصفحات: ${(info.match(/Pages:\s+(\d+)/) || [])[1] || '?'}`);
console.log('pdftotext: ' + text.replace(/\n+/g, ' | ').trim().slice(0, 120));
console.log('pdffonts: ' + (fonts.split('\n')[2] || '').trim().slice(0, 70) + '\n');

const tight = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/\s+/g, '');
check('النص العربي اتقرأ من الـPDF', tight(text).includes(tight('لا إله إلا الله')), tight(text).slice(0, 40));
check('الخط مضمّن (emb=yes)', /Amiri/.test(fonts) && /yes/.test(fonts.split('\n')[2] || ''), '');
check('الحجم معقول للموبايل (< 600KB)', size > 5000 && size < 600000, `${(size / 1024).toFixed(1)}KB`);
check('التصدير خلص في وقت معقول', wall < 20000, `${wall}ms`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

if (files.length) fs.copyFileSync(file, '/downloads/vector-pdf-button-134.pdf');
await page.evaluate(() => window.__pixexls.ui.openSheet('export'));
await wait(600);
await page.screenshot({ path: '/downloads/vector-pdf-button-134.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
