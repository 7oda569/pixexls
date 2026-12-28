import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6d E2E: real timeline frames (add / switch / duplicate / delete / play).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile50-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const pixels = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});
const frames = async () => page.evaluate(() => [...document.querySelectorAll('.tl-frame')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));

await page.click('[data-btab="timeline"]');
await wait(600);
check('تاب الخط الزمني بيفتح بإطار واحد على الأقل', (await frames()).length >= 1, (await frames()).join(' | '));

// draw something, then add a frame and draw something else
await page.click('[data-tool="brush"]');
await wait(150);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.45, box.y + box.h * 0.45, { steps: 10 });
await page.mouse.up();
await wait(600);
await page.click('[data-btab="timeline"]');
await wait(400);
await page.evaluate(() => document.querySelector('#tl-save').click());
await wait(500);
const frame1Pixels = await pixels();
check('الإطار الأول فيه محتوى', frame1Pixels > 100, `${frame1Pixels} px`);

await page.evaluate(() => document.querySelector('#tl-add').click());
await wait(600);
check('إطار جديد اتضاف', (await frames()).length === 2, (await frames()).join(' | '));

await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.75, box.y + box.h * 0.75, { steps: 10 });
await page.mouse.up();
await wait(600);
await page.evaluate(() => document.querySelector('#tl-save').click());
await wait(500);
const frame2Pixels = await pixels();
check('الإطار التاني فيه محتوى أكتر', frame2Pixels > frame1Pixels, `${frame1Pixels} → ${frame2Pixels}`);

// switching back to frame 1 must restore its own state
await page.evaluate(() => document.querySelector('[data-frame="0"]').click());
await wait(900);
const back1 = await pixels();
check('الرجوع للإطار الأول بيرجّع حالته', Math.abs(back1 - frame1Pixels) < frame1Pixels * 0.25, `${back1} vs ${frame1Pixels}`);
await page.evaluate(() => document.querySelector('[data-frame="1"]').click());
await wait(900);
const back2 = await pixels();
check('الرجوع للتاني بيرجّع حالته', Math.abs(back2 - frame2Pixels) < frame2Pixels * 0.25, `${back2} vs ${frame2Pixels}`);

// duplicate + delete
await page.evaluate(() => document.querySelector('#tl-dup').click());
await wait(500);
check('تكرار الإطار شغال', (await frames()).length === 3, (await frames()).join(' | '));
await page.evaluate(() => document.querySelector('#tl-del').click());
await wait(500);
check('حذف الإطار شغال', (await frames()).length === 2, (await frames()).join(' | '));

// play cycles the frames (the canvas keeps changing) and then stops
await page.evaluate(() => document.querySelector('#tl-play').click());
await wait(1700);
const playingLabel = await page.evaluate(() => document.querySelector('#tl-play').textContent.trim());
check('التشغيل بيبدأ (الزرار بيقول إيقاف)', /إيقاف/.test(playingLabel), playingLabel);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/550-timeline.png' });
await wait(2600);
const stopped = await page.evaluate(() => document.querySelector('#tl-play')?.textContent.trim() || '');
check('التشغيل بيقف لوحده بعد الدورة', /تشغيل/.test(stopped), stopped);
// each frame shows a real preview thumbnail
const thumbs = await page.evaluate(() => [...document.querySelectorAll('.tl-thumb')].map((cv) => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 30) n++;
  return n;
}));
check('كل إطار ليه معاينة حقيقية (مش مربع فاضي)', thumbs.length >= 2 && thumbs.every((n) => n > 20), thumbs.join(','));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
