import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5n E2E: selection → path and path → selection (real vector round-trip).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile37-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

await page.click('[data-stab="paths"]');
await wait(400);
const empty = await page.evaluate(() => ({
  fromSel: !!document.querySelector('#path-from-selection'),
  toSelDisabled: document.querySelector('#path-to-selection')?.disabled ?? null
}));
check('زرار «تحديد ← مسار» موجود', empty.fromSel);
check('«مسار ← تحديد» معطّل قبل ما يكون فيه مسار', empty.toSelDisabled === true);

// make a real rectangular selection
await page.click('[data-tool="select-rect"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 12 });
await page.mouse.up();
await wait(500);

await page.click('[data-stab="paths"]');
await wait(400);
await page.click('#path-from-selection');
await wait(700);
const afterConvert = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-pathrow]').length,
  nodes: document.querySelector('[data-pathrow] .ch-val')?.textContent || '',
  toast: document.querySelector('#toast, .toast')?.textContent || '',
  toSelDisabled: document.querySelector('#path-to-selection')?.disabled ?? null
}));
check('التحديد بقى مسار حقيقي في اللوحة', afterConvert.rows === 1, `${afterConvert.rows} rows`);
check('المسار فيه ٤ عُقد (زوايا التحديد)', /4/.test(afterConvert.nodes), afterConvert.nodes);
check('«مسار ← تحديد» بقى مفعّل', afterConvert.toSelDisabled === false);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/430-selection-path.png' });

// path -> selection, then crop proves the selection is real
await page.evaluate(() => document.querySelector('[data-pathrow]').click());
await wait(300);
await page.click('#path-to-selection');
await wait(600);
const toast = await page.evaluate(() => document.querySelector('#toast, .toast')?.textContent || '');
check('المسار اتحوّل لتحديد', /تحديد/.test(toast), toast.slice(0, 40));

const before = await page.evaluate(() => {
  const t = document.querySelector('.statusbar')?.textContent || '';
  return t;
});
await page.click('#strip-crop');
await wait(900);
const cropped = await page.evaluate(() => {
  const t = document.querySelector('.statusbar')?.textContent || '';
  const w = document.querySelector('#pp-w')?.value;
  return { status: t, w };
});
check('القص من التحديد اشتغل (التحديد الناتج حقيقي)', cropped.status !== before || cropped.w !== undefined,
  `${before.slice(-24)} → ${cropped.status.slice(-24)}`);

// deleting the path clears the target button again
await page.click('[data-stab="paths"]');
await wait(400);
const rowsLeft = await page.evaluate(() => document.querySelectorAll('[data-pathrow]').length);
if (rowsLeft) {
  await page.evaluate(() => document.querySelector('[data-pathdel]').click());
  await wait(500);
}
const afterDel = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-pathrow]').length,
  toSelDisabled: document.querySelector('#path-to-selection')?.disabled ?? null
}));
check('حذف المسار بيرجّع الزرار معطّل', afterDel.rows === 0 && afterDel.toSelDisabled === true, `${afterDel.rows} rows`);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
