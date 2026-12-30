// Upload checks at the panels (req. 336): a file that says .png in its name but carries HTML in its
// bytes must be refused where the user picks it, with the reason on screen. The real image still goes
// through, so the check is a filter and not a wall.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A real 1x1 PNG, and an HTML page wearing the same extension.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
writeFileSync('/tmp/real.png', PNG);
writeFileSync('/tmp/fake.png', Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>'));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); localStorage.setItem('pixexls.theme.v1', 'dark'); });

const openSheet = async (kind) => {
  await page.evaluate((k) => window.__pixexls.shell.ui.openSheet(k), kind);
  await page.waitForFunction(() => document.getElementById('sheet')?.hidden === false, { timeout: 15000 });
  await wait(500);
};
const upload = async (sel, path) => {
  const input = await page.$(sel);
  if (!input) return false;
  await input.uploadFile(path);
  await wait(1200);
  return true;
};

// Reference panel: fake image refused, real image accepted.
await openSheet('reference');
check('لوحة المرجع فيها خانة ملف', await upload('#ref-file', '/tmp/fake.png'));
const refFake = await page.evaluate(() => document.querySelector('#ref-state')?.textContent || '');
check('المرجع بيرفض ملف اسمه png وجواه HTML', /مش عارف نوع الملف/.test(refFake), refFake.slice(0, 70));
await upload('#ref-file', '/tmp/real.png');
const refReal = await page.evaluate(() => document.querySelector('#ref-state')?.textContent || '');
check('المرجع بيقبل صورة حقيقية', !/مش عارف نوع الملف/.test(refReal), refReal.slice(0, 70));

// OCR panel: same bytes, same refusal, before the recogniser is ever started.
await openSheet('ocr');
check('لوحة OCR فيها خانة ملف', await upload('#ocr-file', '/tmp/fake.png'));
const ocrFake = await page.evaluate(() => document.querySelector('#ocr-status')?.textContent || '');
check('OCR بيرفض ملف اسمه png وجواه HTML', /مش عارف نوع الملف/.test(ocrFake), ocrFake.slice(0, 70));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
