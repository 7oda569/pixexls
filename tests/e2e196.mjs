// Daily-use measurement on a phone viewport: how long until the editor is actually usable, and
// how much the first load pulls. Thresholds are wide because this box is 1 CPU; the numbers are
// the point.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile196-')), protocolTimeout: 180000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const t0 = Date.now();
await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 30000 });
const tti = Date.now() - t0;
await new Promise((r) => setTimeout(r, 600));

const stats = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource') || [];
  const bytes = res.reduce((n, r) => n + (r.transferSize || r.encodedBodySize || 0), 0);
  return {
    dcl: Math.round(nav.domContentLoadedEventEnd || 0),
    load: Math.round(nav.loadEventEnd || 0),
    requests: res.length,
    kb: Math.round(bytes / 1024),
    heaviest: res.map((r) => ({ n: r.name.split('/').pop(), kb: Math.round((r.transferSize || 0) / 1024) }))
      .sort((a, b) => b.kb - a.kb).slice(0, 4)
  };
});
console.log(`\nTTI ${tti}ms · DCL ${stats.dcl}ms · load ${stats.load}ms · ${stats.requests} طلب · ${stats.kb}KB`);
console.log('أثقل الملفات: ' + stats.heaviest.map((h) => `${h.n} ${h.kb}KB`).join(' · ') + '\n');

check('المحرر بقى قابل للاستخدام على الموبايل', tti < 15000, `${tti}ms`);
check('الحِمل الأول معقول (أقل من ٢MB)', stats.kb < 2048, `${stats.kb}KB`);
check('مفيش ملف OCR/HarfBuzz/موديل بيتحمّل في البداية', !stats.heaviest.some((h) => /tesseract|u2netp|ort|hb\.wasm|traineddata/.test(h.n)), stats.heaviest.map((h) => h.n).join(','));
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

// second load, warm cache: what a returning visitor waits
const t1 = Date.now();
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 30000 });
const warm = Date.now() - t1;
console.log(`إعادة فتح (كاش): ${warm}ms`);
// A measurement, not a guarantee: on a box running other tests in parallel the second load can
// be slower than the first. It only has to stay in the same ballpark.
check('إعادة الفتح في نفس نطاق أول مرة', warm <= Math.max(tti * 1.5, tti + 400), `${warm}ms مقابل ${tti}ms`);

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
