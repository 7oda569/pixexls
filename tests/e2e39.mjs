import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5p E2E: dragging a path node on the canvas (move tool) really moves it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile39-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const bbox = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, n = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const i = (y * cv.width + x) * 4;
    if (d[i + 3] > 40) { n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  return n ? { minX, maxX, minY, maxY, n } : null;
});

// draw a 3-node path with the pen
await page.evaluate(() => document.querySelector('[data-stab="paths"]').click());
await wait(300);
await page.evaluate(() => document.querySelector('#path-new').click());
await wait(300);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const pts = [[0.3, 0.3], [0.5, 0.6], [0.65, 0.3]];
for (const [px, py] of pts) {
  await page.mouse.click(box.x + box.w * px, box.y + box.h * py);
  await wait(150);
}
await wait(400);
const before = await bbox();
check('المسار اترسم على الكانفس', !!before && before.n > 20, before ? `${before.n} px` : 'none');

// grab the middle node with the move tool and drag it
await page.click('[data-tool="move"]');
await wait(200);
const nodeX = box.x + box.w * 0.5, nodeY = box.y + box.h * 0.6;
await page.mouse.move(nodeX, nodeY);
await page.mouse.down();
await page.mouse.move(nodeX - box.w * 0.15, nodeY + box.h * 0.15, { steps: 12 });
await page.mouse.up();
await wait(600);
const after = await bbox();
check('السحب حرّك العُقدة فعلًا (الرسم اتغيّر)', !!after && (Math.abs(after.maxY - before.maxY) > 4 || Math.abs(after.minX - before.minX) > 4 || Math.abs(after.n - before.n) > 8),
  before && after ? `before y${before.maxY} → after y${after.maxY}` : 'none');

// the node count must NOT change (drag ≠ add)
const nodes = await page.evaluate(() => document.querySelector('[data-pathrow] .ch-val')?.textContent || '');
check('عدد العُقد ما اتغيّرش بالسحب', /3/.test(nodes), nodes);

// undo brings the node back
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(700);
const undone = await bbox();
check('التراجع رجّع العُقدة لمكانها', !!undone && Math.abs(undone.maxY - before.maxY) <= 3,
  undone && before ? `y${undone.maxY} vs ${before.maxY}` : 'none');
await page.screenshot({ path: '/workspace/pixexls/tests/shots/450-node-drag.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
