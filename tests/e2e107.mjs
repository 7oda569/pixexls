import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9l E2E: a locked layer really refuses edits — every path, not just the brush.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile107-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

const out = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const layer = store.addLayer('raster', { name: 'مقفولة' });
  store.bus.emit('layer:selected', layer.id);
  // make a real rectangle selection the way the canvas does
  store.selection.begin('rect', { x: 20, y: 20 });
  store.selection.update({ x: 140, y: 140 });
  store.selection.finish();
  // locked: fill must be refused
  layer.locked = true;
  const opsBefore = layer.ops.length;
  const fillLocked = store.fillSelection({ color: '#ff0000', feather: 0, opacity: 1 });
  const opsAfterLocked = layer.ops.length;
  const bgLocked = store.removeBackground ? 'async' : 'none';
  // unlocked: the same fill works
  layer.locked = false;
  const fillOpen = store.fillSelection({ color: '#ff0000', feather: 0, opacity: 1 });
  const opsAfterOpen = layer.ops.length;
  return { fillLocked, opsBefore, opsAfterLocked, fillOpen, opsAfterOpen, bgLocked };
});
check('الملء على طبقة مقفولة بيترفض بسببه', out.fillLocked.ok === false && out.fillLocked.reason === 'lockedLayer', JSON.stringify(out.fillLocked));
check('ومفيش أي عملية اتضافت للطبقة المقفولة', out.opsAfterLocked === out.opsBefore, `${out.opsBefore} → ${out.opsAfterLocked}`);
check('بعد ما تفك القفل نفس الملء بيشتغل', out.fillOpen.ok === true && out.opsAfterOpen === out.opsBefore + 1, `${out.opsAfterOpen}`);

const bg = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const layer = store.active;
  layer.locked = true;
  const r = await store.removeBackground({ mode: 'edges' });
  return r;
});
check('إزالة الخلفية على طبقة مقفولة بترفض', bg.ok === false && bg.reason === 'lockedLayer', JSON.stringify(bg));
await page.screenshot({ path: 'tests/shots/1140-locked.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
