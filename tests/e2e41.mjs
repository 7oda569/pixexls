import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5r E2E: fill selection (with feather), selection → new layer.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile41-')) });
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
const layerCount = async () => page.evaluate(() => document.querySelectorAll('#layer-list .layer-item').length);
const toast = async () => page.evaluate(() => document.querySelector('#toast, .toast')?.textContent || '');

// fill without a selection must refuse
await page.keyboard.down('Shift'); await page.keyboard.press('KeyF'); await page.keyboard.up('Shift');
await wait(300);
check('تعبئة من غير تحديد بتقول السبب', /تحديد/.test(await toast()), (await toast()).slice(0, 30));

// make a rectangular selection and fill it
await page.click('[data-tool="select-rect"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 12 });
await page.mouse.up();
await wait(400);
const empty = await countPixels();
await page.keyboard.down('Shift'); await page.keyboard.press('KeyF'); await page.keyboard.up('Shift');
await wait(700);
const filled = await countPixels();
check('التعبئة رسمت بكسلات جوه التحديد', filled > empty + 500, `${empty} → ${filled}`);
check('رسالة التعبئة ظهرت', /اتعبّى/.test(await toast()), (await toast()).slice(0, 20));

// feather: soften then fill again — edges must gain semi-transparent pixels
const softEdges = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let semi = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 5 && d[i] < 200) semi++;
  return semi;
});
const sharpSemi = await softEdges();
await page.evaluate(() => { document.querySelector('[data-menu="select"]').click(); });
await wait(200);
const featherItem = await page.evaluate(() => [...document.querySelectorAll('.menu-pop .mi')].map((b) => b.textContent.trim()));
check('قائمة التحديد فيها تعبئة/طبقة/حواف', featherItem.some((t) => /حواف/.test(t)) && featherItem.some((t) => /تعبئة/.test(t)), featherItem.join(' | ').slice(0, 80));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.menu-pop .mi')].find((b) => /حواف أنعم/.test(b.textContent));
  btn.click();
});
await wait(300);
await page.keyboard.down('Shift'); await page.keyboard.press('KeyF'); await page.keyboard.up('Shift');
await wait(700);
const softSemi = await softEdges();
check('نعومة الحواف بتزوّد البكسلات النص-شفافة', softSemi > sharpSemi, `${sharpSemi} → ${softSemi}`);

// selection → new layer
const layersBefore = await layerCount();
await page.keyboard.down('Control'); await page.keyboard.press('KeyJ'); await page.keyboard.up('Control');
await wait(800);
const layersAfter = await layerCount();
check('تحديد ← طبقة جديدة', layersAfter === layersBefore + 1, `${layersBefore} → ${layersAfter}`);
check('رسالة الطبقة الجديدة', /طبقة جديدة/.test(await toast()), (await toast()).slice(0, 30));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/470-fill-feather.png' });

// undo removes the new layer
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(700);
check('التراجع شال الطبقة الجديدة', (await layerCount()) === layersBefore);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
