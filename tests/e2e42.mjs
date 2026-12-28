import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5s E2E: invert selection really inverts (fill outside instead of inside).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile42-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const filledInside_check = (v) => v < 10;
const toast = async () => page.evaluate(() => document.querySelector('#toast, .toast')?.textContent || '');
// pixel at the canvas centre (inside the selection) and near a corner (outside it)
const probe = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const at = (px, py) => { const d = ctx.getImageData(Math.round(cv.width * px), Math.round(cv.height * py), 1, 1).data; return d[3]; };
  return { inside: at(0.45, 0.45), outside: at(0.08, 0.08) };
});

await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyI'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
await wait(300);
check('عكس التحديد من غير تحديد بيقول السبب', /تحديد/.test(await toast()), (await toast()).slice(0, 30));

// select a rectangle in the middle
await page.click('[data-tool="select-rect"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.35, box.y + box.h * 0.35);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.55, box.y + box.h * 0.55, { steps: 10 });
await page.mouse.up();
await wait(400);

// invert the selection, then fill: the OUTSIDE must be painted, the inside must stay empty
await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyI'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
await wait(400);
check('رسالة العكس ظهرت', /اتعكس/.test(await toast()), (await toast()).slice(0, 20));
await page.keyboard.down('Shift'); await page.keyboard.press('KeyF'); await page.keyboard.up('Shift');
await wait(700);
const filledOutside = await probe();
check('بعد العكس: الخارج اتعبّى والداخل فضل فاضي', filledOutside.outside > 100 && filledInside_check(filledOutside.inside), JSON.stringify(filledOutside));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/480-invert-selection.png' });

// toggling the invert again restores the original selection
await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyI'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
await wait(300);
check('العكس تاني بيرجّع التحديد الأصلي', /رجع/.test(await toast()), (await toast()).slice(0, 20));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
