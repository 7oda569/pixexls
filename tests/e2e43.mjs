import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5t E2E: expand / contract the selection (real geometry).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile43-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const countPixels = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const selectRect = async () => {
  await page.click('[data-tool="select-rect"]');
  await wait(150);
  await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.55, box.y + box.h * 0.55, { steps: 10 });
  await page.mouse.up();
  await wait(350);
};
const fill = async () => {
  await page.keyboard.down('Shift'); await page.keyboard.press('KeyF'); await page.keyboard.up('Shift');
  await wait(600);
};
const menuAction = async (text) => {
  await page.evaluate(() => document.querySelector('[data-menu="select"]').click());
  await wait(200);
  await page.evaluate((t) => {
    const btn = [...document.querySelectorAll('.menu-pop .mi')].find((b) => b.textContent.includes(t));
    if (btn) btn.click();
  }, text);
  await wait(400);
};

// baseline: plain selection fill
await selectRect();
await fill();
const plain = await countPixels();
check('تعبئة تحديد عادي شغالة', plain > 500, `${plain} px`);

// undo clears the fill and the selection, then repeat with expand
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(500);
await selectRect();
await menuAction('توسيع التحديد');
await fill();
const expanded = await countPixels();
check('توسيع التحديد كبّر المساحة المليانة', expanded > plain * 1.15, `${plain} → ${expanded}`);

await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(500);
await selectRect();
await menuAction('تضييق التحديد');
await fill();
const contracted = await countPixels();
check('تضييق التحديد صغّر المساحة المليانة', contracted > 0 && contracted < plain * 0.9, `${plain} → ${contracted}`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/490-expand-contract.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
