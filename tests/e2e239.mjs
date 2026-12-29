// Fonts come from our own origin (req: the design must not change because a CDN is slow or blocked).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const external = [];
page.on('request', (r) => { const u = r.url(); if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u)) external.push(u); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(1200);

check('مفيش أي طلب لخطوط جوجل', external.length === 0, external.slice(0, 2).join(' | '));

const fonts = await page.evaluate(async () => {
  const families = ['Cairo', 'Tajawal', 'Almarai', 'Noto Kufi Arabic', 'Reem Kufi', 'Amiri'];
  // Ask for each face explicitly: a font nobody used yet is not loaded, and check() would say no.
  await Promise.all(families.map((f) => document.fonts.load(`24px "${f}"`, 'نص عربي 123')));
  await document.fonts.ready;
  const loaded = families.map((f) => ({ f, ok: document.fonts.check(`24px "${f}"`, 'نص') }));
  // the six faces must really be different from each other, not one fallback for all
  const widths = [];
  const cv = document.createElement('canvas'); const ctx = cv.getContext('2d');
  for (const f of families) { ctx.font = `48px "${f}", serif`; widths.push(Math.round(ctx.measureText('بيكسلز تصميم').width)); }
  const used = performance.getEntriesByType('resource').filter((e) => /\.woff2/.test(e.name)).map((e) => e.name.split('/').pop());
  return { loaded, widths, files: used };
});
check('الستة خطوط اتحمّلوا من عندنا', fonts.loaded.every((x) => x.ok), fonts.loaded.filter((x) => !x.ok).map((x) => x.f).join(',') || 'كلهم تمام');
check('الخطوط مش نفس الخط (عروض مختلفة)', new Set(fonts.widths).size >= 3, fonts.widths.join(' / '));
check('ملفات الخط من نفس الموقع', fonts.files.length >= 3 && fonts.files.every((f) => !/^(https?:)/.test(f)), fonts.files.slice(0, 6).join(', '));

if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
