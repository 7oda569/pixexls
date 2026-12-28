import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5g E2E: gradients on text layers (not just shapes).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile30-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

// add a real text layer through the quick tools
await page.click('[data-qt="6"]');
await wait(800);
const layerName = await page.evaluate(() => document.querySelector('#layer-list .layer-item .layer-name')?.textContent?.trim() || '');
check('اتضاف نص حقيقي على الكانفس', layerName.length > 0, layerName);

await page.click('[data-btab="gradients"]');
await wait(400);
const state = await page.evaluate(() => ({
  enabled: [...document.querySelectorAll('[data-grad]')].every((b) => !b.disabled),
  note: document.querySelector('#bottom-body .small-note')?.textContent || ''
}));
check('التدرجات مفعّلة على النص (مش الأشكال بس)', state.enabled, state.note.slice(0, 40));

// measure the text pixels before the gradient
const measure = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const i = (y * cv.width + x) * 4;
    if (img[i + 3] > 60) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (maxX < 0) return null;
  const band = (y0, y1) => {
    let sum = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = minX; x <= maxX; x++) {
      const i = (y * cv.width + x) * 4;
      if (img[i + 3] > 60) { sum += (img[i] + img[i + 1] + img[i + 2]) / 3; n++; }
    }
    return n ? sum / n : null;
  };
  const mid = Math.round((minY + maxY) / 2);
  return { box: [minX, minY, maxX, maxY], top: band(minY, mid), bottom: band(mid, maxY + 1) };
});
const before = await measure();
check('النص ظاهر على الكانفس قبل التدرج', !!before && before.top !== null && before.bottom !== null, JSON.stringify(before && before.box));

// mono = white -> near-black, vertical: top of the glyphs must get brighter than the bottom
await page.click('[data-grad="mono"]');
await wait(700);
const after = await measure();
check('التدرج بيتطبّق على بكسلات النص', !!after && after.top !== null && Math.abs(after.top - after.bottom) > 10,
  after ? `top=${after.top?.toFixed(0)} bottom=${after.bottom?.toFixed(0)}` : 'no pixels');
check('اتجاه التدرج صح (فوق أفتح من تحت)', !!after && after.top > after.bottom, after ? `${after.top?.toFixed(0)} > ${after.bottom?.toFixed(0)}` : '');
await page.screenshot({ path: '/workspace/pixexls/tests/shots/380-text-gradient.png' });

// clear it
await page.evaluate(() => document.querySelector('#grad-clear').click());
await wait(600);
const cleared = await measure();
check('«بدون تدرج» بيرجّع لون النص الواحد', !!cleared && Math.abs(cleared.top - cleared.bottom) < 14,
  cleared ? `top=${cleared.top?.toFixed(0)} bottom=${cleared.bottom?.toFixed(0)}` : '');

// shapes must still work (no regression)
await page.click('[data-tool="shape"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.25, box.y + box.h * 0.7);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.9, { steps: 10 });
await page.mouse.up();
await wait(600);
await page.click('[data-btab="gradients"]');
await wait(400);
const shapeState = await page.evaluate(() => ({ enabled: [...document.querySelectorAll('[data-grad]')].every((b) => !b.disabled) }));
check('التدرج على الأشكال لسه شغال', shapeState.enabled);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
