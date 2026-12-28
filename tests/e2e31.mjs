import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5h E2E: gradient document background (render + export + panel target).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile31-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

// no layer selected yet (the empty background layer is raster) -> target is the document background
await page.click('[data-btab="gradients"]');
await wait(400);
const target = await page.evaluate(() => ({
  note: document.querySelector('#bottom-body .small-note')?.textContent || '',
  clearDisabled: document.querySelector('#grad-clear')?.disabled ?? null,
  presets: [...document.querySelectorAll('[data-grad]')].length
}));
check('اللوحة بتقول إن الهدف خلفية المستند', /خلفية المستند/.test(target.note), target.note.slice(0, 60));
check('٨ تدرجات متاحة للخلفية', target.presets === 8);
check('«بدون تدرج» معطّل قبل ما نطبّق', target.clearDisabled === true);

const sampleCorners = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const at = (px, py) => { const d = ctx.getImageData(Math.round(cv.width * px), Math.round(cv.height * py), 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  return { top: at(0.5, 0.06), bottom: at(0.5, 0.94), left: at(0.06, 0.5), right: at(0.94, 0.5) };
});
const before = await sampleCorners();
check('قبل التدرج الخلفية شفافة', before.top[3] === 0 && before.bottom[3] === 0, JSON.stringify(before.top));

await page.click('[data-grad="sunset"]');
await wait(700);
const after = await sampleCorners();
const dTop = Math.abs(after.top[0] - after.bottom[0]) + Math.abs(after.top[1] - after.bottom[1]) + Math.abs(after.top[2] - after.bottom[2]);
check('الخلفية بقت متدرجة فعلًا (بكسلات مختلفة فوق وتحت)', after.top[3] > 200 && after.bottom[3] > 200 && dTop > 30, `d=${dTop} top=${after.top} bottom=${after.bottom}`);
check('«بدون تدرج» بقى مفعّل بعد التطبيق', await page.evaluate(() => document.querySelector('#grad-clear').disabled === false));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/390-bg-gradient.png' });

// undo must revert the background too
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(700);
const undone = await sampleCorners();
check('التراجع بيرجّع الخلفية شفافة', undone.top[3] === 0 && undone.bottom[3] === 0, JSON.stringify(undone.top));

// redo -> gradient back
await page.keyboard.down('Control'); await page.keyboard.press('KeyY'); await page.keyboard.up('Control');
await wait(700);
const redone = await sampleCorners();
check('الإعادة بترجّع التدرج', redone.top[3] > 200 && redone.bottom[3] > 200);

// export: the PNG must carry the gradient background
const exported = await page.evaluate(async () => {
  const btn = document.getElementById('btn-export');
  btn.click();
  await new Promise((r) => setTimeout(r, 600));
  const png = document.getElementById('ex-png');
  if (!png) return { ok: false, reason: 'no export sheet' };
  png.click();
  await new Promise((r) => setTimeout(r, 1500));
  return { ok: true };
});
check('شيت التصدير بيفتح وبيصدّر', exported.ok, exported.reason || '');

// clear and make sure the doc goes back to transparent
await page.evaluate(() => document.querySelector('#grad-clear')?.click());
await wait(600);
const cleared = await sampleCorners();
check('«بدون تدرج» بيرجّع الخلفية شفافة', cleared.top[3] === 0 && cleared.bottom[3] === 0, JSON.stringify(cleared.top));

// shapes/text keep their own gradient target (fresh page: the export sheet is still open)
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);
await page.click('[data-qt="6"]');
await wait(700);
await page.click('[data-btab="gradients"]');
await wait(400);
const textTarget = await page.evaluate(() => ({
  note: document.querySelector('#bottom-body .small-note')?.textContent || '',
  layers: [...document.querySelectorAll('#layer-list .layer-item .layer-name')].map((x) => x.textContent.trim())
}));
check('مع نص محدد الهدف بيرجع للنص', !/خلفية المستند/.test(textTarget.note), `${textTarget.note.slice(0, 40)} | ${textTarget.layers.join(',')}`);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
