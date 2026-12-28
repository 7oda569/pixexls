import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5z E2E: step log (req. 29) — every action is recorded with a readable label.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile47-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// do three different real actions
await page.click('[data-qt="6"]');                 // add a text layer
await wait(600);
// paint on the raster background layer (text layers don't take brush strokes)
await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#layer-list .layer-item')];
  const bg = rows[rows.length - 1];
  if (bg) bg.click();
});
await wait(300);
await page.click('[data-tool="brush"]');
await wait(150);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.4);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 10 });
await page.mouse.up();
await wait(600);
await page.evaluate(() => window.__pixexls.ui.openSheet('versions'));
await wait(800);

const log = await page.evaluate(() => {
  const el = document.querySelector('#step-log');
  if (!el) return null;
  return { items: [...el.querySelectorAll('li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()).slice(0, 8) };
});
check('سجل الخطوات موجود في شيت الإصدارات', !!log && log.items.length >= 2, log ? `${log.items.length} steps` : 'none');
check('السجل فيه خطوة الرسم بالفرشاة', !!log && log.items.some((t) => /رسم|مسح|فرشاة/.test(t)), log ? log.items.join(' | ').slice(0, 80) : '');
check('السجل فيه خطوة إضافة طبقة', !!log && log.items.some((t) => /إضافة طبقة/.test(t)), log ? log.items.join(' | ').slice(0, 80) : '');
check('كل خطوة معاها وقت', !!log && /\d{1,2}:\d{2}/.test(log.items[0] || ''), log ? log.items[0] : '');

// undo then a new action adds a fresh step at the top
await page.evaluate(() => document.querySelector('#sheet-close')?.click());
await wait(300);
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(500);
await page.click('[data-qt="6"]');
await wait(600);
await page.evaluate(() => window.__pixexls.ui.openSheet('versions'));
await wait(700);
const log2 = await page.evaluate(() => [...document.querySelectorAll('#step-log li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()).slice(0, 3));
check('خطوة جديدة بتتضاف بعد أي إجراء', log2.length >= 2 && /إضافة طبقة/.test(log2[0]), log2.join(' | ').slice(0, 70));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/530-step-log.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
