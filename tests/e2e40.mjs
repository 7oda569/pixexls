import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5q E2E: cut / copy / paste inside a selection (real pixels).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile40-')) });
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

// paint a fat stroke so there is something to cut
await page.click('[data-tool="brush"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.7, box.y + box.h * 0.7, { steps: 20 });
await page.mouse.up();
await wait(500);
const painted = await countPixels();
check('في بكسلات مرسومة', painted > 200, `${painted} px`);

// no selection yet: copy must refuse honestly
await page.keyboard.down('Control'); await page.keyboard.press('KeyC'); await page.keyboard.up('Control');
await wait(300);
check('نسخ من غير تحديد بيقول السبب', /تحديد/.test(await toast()), (await toast()).slice(0, 30));

// select a rectangle covering half the stroke
await page.click('[data-tool="select-rect"]');
await wait(200);
await page.mouse.move(box.x + box.w * 0.25, box.y + box.h * 0.25);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.5, { steps: 12 });
await page.mouse.up();
await wait(400);

await page.keyboard.down('Control'); await page.keyboard.press('KeyC'); await page.keyboard.up('Control');
await wait(400);
check('النسخ شغال جوه التحديد', /اتنسخ/.test(await toast()), (await toast()).slice(0, 30));

const beforeCut = await countPixels();
await page.keyboard.down('Control'); await page.keyboard.press('KeyX'); await page.keyboard.up('Control');
await wait(600);
const afterCut = await countPixels();
check('القص شال بكسلات جوّه التحديد بس', afterCut < beforeCut && afterCut > 0, `${beforeCut} → ${afterCut}`);

const layersBefore = await layerCount();
await page.keyboard.down('Control'); await page.keyboard.press('KeyV'); await page.keyboard.up('Control');
await wait(700);
const layersAfter = await layerCount();
const afterPaste = await countPixels();
check('اللصق عمل طبقة جديدة', layersAfter === layersBefore + 1, `${layersBefore} → ${layersAfter}`);
check('البكسلات رجعت باللصق', afterPaste > afterCut, `${afterCut} → ${afterPaste}`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/460-cut-paste.png' });

// undo the paste, then the cut
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(600);
const undonePaste = await layerCount();
check('التراجع شال طبقة اللصق', undonePaste === layersBefore, `${undonePaste}`);
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(600);
const undoneCut = await countPixels();
check('التراجع رجّع بكسلات القص', undoneCut > afterCut, `${afterCut} → ${undoneCut}`);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
