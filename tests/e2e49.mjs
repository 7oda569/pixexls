import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6b E2E: graceful degradation when local storage is unavailable (req. 275).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile49-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
// simulate a browser where IndexedDB is blocked (private mode / policy)
await page.evaluateOnNewDocument(() => {
  try { Object.defineProperty(window, 'indexedDB', { get: () => undefined, configurable: true }); } catch (e) { /* ignore */ }
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);

const boot = await page.evaluate(() => ({ canvas: !!document.getElementById('view'), docName: document.querySelector('#doc-name')?.value || '' }));
check('التطبيق بيفتح عادي من غير IndexedDB', boot.canvas, boot.docName);

// drawing must still work even though saving fails
await page.click('[data-tool="brush"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.4);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 12 });
await page.mouse.up();
await wait(2000);
const painted = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});
check('الرسم شغال رغم فشل الحفظ', painted > 200, `${painted} px`);

const status = await page.evaluate(() => {
  const el = document.querySelector('#save-state, .save-state');
  return el ? el.textContent.trim() : '';
});
check('شريط الحالة بيقول «الحفظ فشل» بصراحة', /فشل/.test(status), status);
check('مفيش انهيار للصفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/540-save-failed.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
