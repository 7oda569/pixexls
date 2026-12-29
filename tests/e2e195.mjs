// OCR from an uploaded image, inside the editor: no layer needed, the result still becomes a
// text layer. Measured like the other OCR paths (time + words), not just "it ran".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const REFERENCE = ['الطبقات', 'طبقة نص', 'قلم', 'تسطيح الكل', 'مخفية', 'مقفولة', 'ظاهر'];
const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640\u200E\u200F\u202A-\u202E]/g, '').replace(/\s+/g, '');

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile195-')), protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

await page.evaluate(() => window.__pixexls.ui.openSheet('ocr'));
await wait(700);
check('لوحة OCR فيها «استخرج من صورة مرفوعة»', await page.$('#ocr-pick') !== null, '');
check('وفيها لينك الصفحة المستقلة', await page.evaluate(() => !!document.querySelector('a[href="ocr.html"]')), '');

const input = await page.$('#ocr-file');
await input.uploadFile('/workspace/pixexls/tests/fixtures/mobile-layers-121.png');
const t0 = Date.now();
await page.waitForFunction(() => {
  const s = document.querySelector('#ocr-status');
  return s && /\d+ms/.test(s.textContent || '');
}, { timeout: 200000, polling: 250 });
const wall = Date.now() - t0;

const out = await page.evaluate(() => ({
  text: document.querySelector('#ocr-text').value,
  status: document.querySelector('#ocr-status').textContent,
  layerEnabled: !document.querySelector('#ocr-layer').disabled
}));
const flat = norm(out.text);
const found = REFERENCE.filter((w) => flat.includes(norm(w)));
const engineMs = Number((out.status.match(/(\d+)ms/) || [])[1] || 0);
const conf = Number((out.status.match(/ثقة\s*(\d+)/) || [])[1] || 0);
console.log(`\nصورة مرفوعة: ${found.length}/${REFERENCE.length} كلمة · ثقة ${conf}% · ${engineMs}ms · إجمالي ${wall}ms`);
console.log('النص: ' + out.text.replace(/\n+/g, ' | ').slice(0, 160) + '\n');

check('الصورة المرفوعة اتقرأت من غير طبقة', out.text.trim().length > 40, `${out.text.trim().length} حرف`);
check('الكلمات المرجعية موجودة (≥ ٥ من ٧)', found.length >= 5, `${found.length}/7`);
check('الثقة والزمن مسجّلين', conf >= 45 && engineMs > 0, `${conf}% · ${engineMs}ms`);
check('زرار «حطها طبقة نص» اتفتح', out.layerEnabled, '');

const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  document.querySelector('#ocr-layer').click();
  await new Promise((r) => setTimeout(r, 700));
  return store.doc.layers.filter((l) => l.type === 'text').length;
});
check('وبقت طبقة نص على الكانفس', added >= 1, `${added} طبقة`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/downloads/ocr-upload-139.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
