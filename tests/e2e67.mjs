import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6z E2E: the command palette remembers what you actually run.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile67-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const openPalette = async () => {
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await wait(400);
};
const topLabels = async () => page.evaluate(() => [...document.querySelectorAll('.cp-item .cp-label')].map((b) => b.textContent.trim()).slice(0, 4));

await page.evaluate(() => window.__pixexls.store && localStorage.removeItem('pixexls.recentCommands.v1'));
await openPalette();
const before = await topLabels();
check('أول مرة: اللوحة بتبدأ من أول الأوامر', before.length > 0, before.join(' | '));
await page.keyboard.press('Escape');
await wait(300);

// run three commands from the palette
const runFromPalette = async (query) => {
  await openPalette();
  await page.type('#cp-input', query);
  await wait(350);
  await page.keyboard.press('Enter');
  await wait(500);
};
await runFromPalette('لوحة الطبقات');
await runFromPalette('أداة النص');
await runFromPalette('تكبير');

const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pixexls.recentCommands.v1') || '[]'));
check('الأوامر اللي اتنفّذت اتسجلت', stored.length === 3, stored.join(' | '));
check('آخر أمر هو الأول في القايمة', /تكبير|Zoom/.test(stored[0] || ''), stored[0]);

await openPalette();
const after = await topLabels();
check('اللوحة بتفتح على آخر الأوامر', /تكبير|Zoom/.test(after[0] || '') && after.length >= 3, after.join(' | '));

// still searchable — typing filters as before
await page.type('#cp-input', 'فرشاة');
await wait(350);
const filtered = await topLabels();
check('البحث لسه شغال بعد الترتيب الجديد', filtered.some((t) => /فرشاة/.test(t)), filtered.join(' | '));
await page.keyboard.press('Escape');
await wait(300);

// survives a reload
await page.reload({ waitUntil: 'networkidle2' });
await wait(1600);
await openPalette();
const afterReload = await topLabels();
check('الترتيب بيفضل بعد إعادة التحميل', /تكبير|Zoom/.test(afterReload[0] || ''), afterReload.join(' | '));

const limit = await page.evaluate(async () => {
  const { shell } = window.__pixexls;
  for (let i = 0; i < 9; i += 1) shell.rememberCommand(`أمر ${i}`);
  return shell.recentCommands().length;
});
check('القايمة محدودة بـ٥ أوامر', limit === 5, String(limit));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/720-palette-recents.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
