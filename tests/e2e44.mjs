import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5u E2E: real share (Web Share API) with an honest fallback.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile44-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

// stub the share API so the test can see exactly what the app hands to the OS
await page.evaluateOnNewDocument(() => {
  window.__shared = null;
  navigator.canShare = (data) => !!(data && data.files && data.files.length);
  navigator.share = async (data) => { window.__shared = { files: data.files.map((f) => ({ name: f.name, type: f.type, size: f.size })), title: data.title }; };
});
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const btn = await page.evaluate(() => {
  const b = document.getElementById('btn-share');
  return b ? { exists: true, disabled: b.disabled, text: b.textContent.trim() } : { exists: false };
});
check('زرار المشاركة موجود ومش معطّل ولا مكتوب عليه «قريبًا»', btn.exists && !btn.disabled && !/قريبًا/.test(btn.text), btn.text || '');

// the share button now opens the share panel; the PNG lives in it
await page.click('#btn-share');
await wait(500);
const panelOpened = await page.evaluate(() => !document.getElementById('sheet').hidden && !!document.querySelector('#sh-png'));
check('زر المشاركة بيفتح لوحة المشاركة (لينك + صورة)', panelOpened, '');
await page.evaluate(() => document.querySelector('#sh-png').click());
await wait(1200);
const shared = await page.evaluate(() => window.__shared);
check('المشاركة بتبعت ملف PNG حقيقي للنظام', !!shared && shared.files.length === 1 && shared.files[0].type === 'image/png', shared ? JSON.stringify(shared.files[0]) : 'none');
check('الملف فيه بيانات فعلية', !!shared && shared.files[0].size > 1000, shared ? `${shared.files[0].size} bytes` : '');
const toast1 = await page.evaluate(() => document.querySelector('#toast, .toast')?.textContent || '');
check('رسالة نجاح المشاركة', /قائمة المشاركة/.test(toast1), toast1.slice(0, 30));

// fallback: no share API at all
await page.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; });
await page.click('#btn-share');
await wait(400);
await page.evaluate(() => document.querySelector('#sh-png').click());
await wait(1200);
const toast2 = await page.evaluate(() => document.querySelector('#toast, .toast')?.textContent || '');
check('من غير دعم مشاركة: بينزّل الصورة ويقولها', /نزّلنا الصورة/.test(toast2), toast2.slice(0, 40));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/500-share.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
