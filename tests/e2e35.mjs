import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5l E2E: gradient tint on raster layers (paints over the layer's own pixels).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile35-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

// paint real pixels on the raster background layer with the brush
await page.click('[data-tool="brush"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.25);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.55, box.y + box.h * 0.75, { steps: 20 });
await page.mouse.up();
await wait(600);

const sample = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const rows = [];
  for (let y = 0; y < cv.height; y++) {
    let sum = [0, 0, 0], n = 0;
    for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      if (d[i + 3] > 60) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; n++; }
    }
    if (n > 3) rows.push({ y, r: sum[0] / n, g: sum[1] / n, b: sum[2] / n });
  }
  if (!rows.length) return null;
  const top = rows[0], bottom = rows[rows.length - 1];
  const mid = rows[Math.floor(rows.length / 2)];
  return { count: rows.length, top, bottom, mid };
});
const before = await sample();
check('الفرشاة رسمت بكسلات فعلًا', !!before && before.count > 50, before ? `${before.count} rows` : 'none');

await page.click('[data-btab="gradients"]');
await wait(400);
const target = await page.evaluate(() => ({ note: document.querySelector('#bottom-body .small-note')?.textContent || '' }));
check('الهدف بقى الطبقة النقطية (تلوين بتدرج)', /تلوين بتدرج/.test(target.note), target.note.slice(0, 60));

await page.click('[data-grad="ocean"]');
await wait(800);
const after = await sample();
const dTopBottom = Math.abs(after.top.r - after.bottom.r) + Math.abs(after.top.g - after.bottom.g) + Math.abs(after.top.b - after.bottom.b);
check('التدرج لوّن البكسلات فعلًا', !!after && (Math.abs(after.mid.r - before.mid.r) + Math.abs(after.mid.b - before.mid.b)) > 25,
  after ? `before mid rgb=${before.mid.r.toFixed(0)},${before.mid.g.toFixed(0)},${before.mid.b.toFixed(0)} → after=${after.mid.r.toFixed(0)},${after.mid.g.toFixed(0)},${after.mid.b.toFixed(0)}` : 'none');
check('التدرج بيتغيّر من فوق لتحت على الطبقة', !!after && dTopBottom > 20, `d=${dTopBottom.toFixed(0)}`);
check('البكسلات اللي مش مرسومة فضلت شفافة (source-atop)', await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(2, 2, 1, 1).data;
  return d[3] === 0;
}));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/410-raster-gradient.png' });

// undo restores the painted pixels
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(700);
const undone = await sample();
check('التراجع بيرجّع ألوان الفرشاة', !!undone && Math.abs(undone.mid.r - before.mid.r) < 12 && Math.abs(undone.mid.b - before.mid.b) < 12,
  undone ? `${undone.mid.r.toFixed(0)},${undone.mid.b.toFixed(0)}` : 'none');

// clear via the panel button
await page.keyboard.down('Control'); await page.keyboard.press('KeyY'); await page.keyboard.up('Control');
await wait(600);
await page.evaluate(() => document.querySelector('#grad-clear')?.click());
await wait(600);
const cleared = await sample();
check('«بدون تدرج» بيرجّع ألوان الطبقة الأصلية', !!cleared && Math.abs(cleared.mid.r - before.mid.r) < 12 && Math.abs(cleared.mid.b - before.mid.b) < 12,
  cleared ? `${cleared.mid.r.toFixed(0)},${cleared.mid.b.toFixed(0)}` : 'none');
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
