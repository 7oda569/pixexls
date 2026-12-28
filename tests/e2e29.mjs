import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5f E2E: real gradients on shape layers (bottom panel tab).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile29-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const tab = await page.evaluate(() => ({ exists: !!document.querySelector('[data-btab="gradients"]'), soon: document.querySelector('[data-btab="gradients"]')?.hasAttribute('data-soon') || false }));
check('تاب التدرجات موجود في اللوحة السفلية', tab.exists && !tab.soon);

await page.click('[data-btab="gradients"]');
await wait(400);
const noShape = await page.evaluate(() => ({
  presets: document.querySelectorAll('[data-grad]').length,
  disabled: [...document.querySelectorAll('[data-grad]')].every((b) => b.disabled),
  note: document.querySelector('#bottom-body .small-note')?.textContent || ''
}));
check('٨ تدرجات جاهزة', noShape.presets === 8, String(noShape.presets));
check('من غير شكل محدد: الهدف بيبقى خلفية المستند (رسالة صريحة)', /خلفية المستند/.test(noShape.note), noShape.note.slice(0, 40));

// draw a real rectangle shape on the canvas
await page.click('[data-tool="shape"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.7, box.y + box.h * 0.65, { steps: 12 });
await page.mouse.up();
await wait(600);

await page.click('[data-btab="gradients"]');
await wait(400);
const withShape = await page.evaluate(() => ({
  enabled: [...document.querySelectorAll('[data-grad]')].every((b) => !b.disabled),
  layerType: document.querySelector('#layer-list .layer-item .layer-name')?.textContent?.trim() || ''
}));
check('بعد رسم شكل: التدرجات بقت مفعّلة', withShape.enabled, withShape.layerType);

// flat fill first: sample two points inside the shape
const sample = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const pts = [[0.35, 0.35], [0.65, 0.35], [0.35, 0.62], [0.65, 0.62], [0.5, 0.48]];
  return pts.map(([px, py]) => {
    const d = ctx.getImageData(Math.round(cv.width * px), Math.round(cv.height * py), 1, 1).data;
    return [d[0], d[1], d[2]];
  });
});
const spread = (pts) => {
  let max = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = Math.abs(pts[i][0] - pts[j][0]) + Math.abs(pts[i][1] - pts[j][1]) + Math.abs(pts[i][2] - pts[j][2]);
    if (d > max) max = d;
  }
  return max;
};
const flat = await sample();
check('قبل التدرج: الشكل لون واحد', spread(flat) < 14, `spread=${spread(flat)}`);

await page.click('[data-grad="purple"]');
await wait(700);
const graded = await sample();
const diff = spread(graded);
check('التدرج بيتطبّق فعلًا على بكسلات الشكل', diff > 25, `spread=${diff} ${JSON.stringify(graded)}`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/370-gradient.png' });

// radial preset too
await page.click('[data-grad="rose"]');
await wait(600);
const radial = await sample();
const rdiff = spread(radial);
check('تدرج دائري كمان بيغيّر البكسلات', rdiff > 10, `spread=${rdiff}`);

// clear back to flat
await page.evaluate(() => document.querySelector('#grad-clear').click());
await wait(600);
const cleared = await sample();
const cdiff = spread(cleared);
check('«بدون تدرج» بيرجّع اللون الواحد', cdiff < 14, `spread=${cdiff}`);

// undo must revert the gradient (it goes through the real history)
await page.click('[data-grad="ocean"]');
await wait(500);
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(600);
const undone = await sample();
const udiff = spread(undone);
check('التراجع بيلغي التدرج (داخل الهيستوري الحقيقي)', udiff < 14, `spread=${udiff}`);

// other bottom tabs still fine
await page.click('[data-btab="swatches"]');
await wait(300);
const sw = await page.evaluate(() => document.querySelectorAll('.swatch').length);
check('تاب العينات لسه شغال', sw > 10, String(sw));
await page.click('[data-btab="timeline"]');
await wait(400);
// The timeline used to be an honest «قريبًا» placeholder; it is real now, so the
// check asserts the real panel instead of the placeholder.
const tl = await page.evaluate(() => ({
  frames: document.querySelectorAll('.tl-frame').length,
  addBtn: !!document.querySelector('#tl-add'),
  videoBtn: !!document.querySelector('#tl-video')
}));
check('الخط الزمني بقى حقيقي (إطارات + إضافة + تصدير فيديو)', tl.frames >= 1 && tl.addBtn && tl.videoBtn, JSON.stringify(tl));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
