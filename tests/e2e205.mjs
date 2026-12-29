// Rulers: numbers along the top and left edge that follow pan/zoom, and dragging out of a ruler
// drops a guide exactly where the pointer is.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile205-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const geo = await page.evaluate(() => {
  const { store, view } = window.__pixexls;
  store.doc.guides = [];
  store.setRulers(true);
  view.fit();
  const h = document.getElementById('ruler-h');
  const v = document.getElementById('ruler-v');
  const stage = document.getElementById('stage').getBoundingClientRect();
  const wrap = document.getElementById('canvas-wrap').getBoundingClientRect();
  // count painted pixels in the ruler canvases: a blank ruler would be 0
  const count = (cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
    return n;
  };
  return {
    hVisible: !h.classList.contains('hidden'), vVisible: !v.classList.contains('hidden'),
    hSize: { w: h.clientWidth, h: h.clientHeight }, vSize: { w: v.clientWidth, h: v.clientHeight },
    hPainted: count(h), vPainted: count(v),
    zoom: store.view.zoom,
    offset: { x: wrap.left - stage.left, y: wrap.top - stage.top }
  };
});
check('المساطر ظاهرة افتراضيًا بالحجم الصح', geo.hVisible && geo.vVisible && geo.hSize.h >= 16 && geo.vSize.w >= 16,
  `${geo.hSize.w}×${geo.hSize.h} · ${geo.vSize.w}×${geo.vSize.h}`);
check('المساطر مرسومة فعلًا (علامات مش فاضية)', geo.hPainted > 1000 && geo.vPainted > 1000, `${geo.hPainted} · ${geo.vPainted}`);

// drag out of the top ruler: a horizontal guide (y) at the pointer's document y
const rulerBox = await page.evaluate(() => {
  const h = document.getElementById('ruler-h').getBoundingClientRect();
  const stage = document.getElementById('stage').getBoundingClientRect();
  const wrap = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { hx: h.left + 300, hy: h.top + 8, stageLeft: stage.left, stageTop: stage.top, wrapTop: wrap.top, zoom: window.__pixexls.store.view.zoom };
});
const dropDocY = 260;
const dropClientY = rulerBox.wrapTop + dropDocY * rulerBox.zoom;
await page.mouse.move(rulerBox.hx, rulerBox.hy);
await page.mouse.down();
for (let i = 1; i <= 6; i += 1) {
  await page.mouse.move(rulerBox.hx, rulerBox.hy + ((dropClientY - rulerBox.hy) * i) / 6);
  await wait(30);
}
await page.mouse.up();
await wait(400);
const fromTop = await page.evaluate(() => (window.__pixexls.store.doc.guides || []).map((g) => `${g.axis}:${g.pos}`));
check('السحب من المسطرة العلوية بيعمل دليل أفقي في مكانه', fromTop.length === 1 && fromTop[0].startsWith('y:') && Math.abs(Number(fromTop[0].split(':')[1]) - 260) <= 2,
  fromTop.join(','));

// drag out of the left ruler: a vertical guide (x)
const leftBox = await page.evaluate(() => {
  const v = document.getElementById('ruler-v').getBoundingClientRect();
  const wrap = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { vx: v.left + 8, vy: v.top + 300, wrapLeft: wrap.left, zoom: window.__pixexls.store.view.zoom };
});
const dropClientX = leftBox.wrapLeft + 420 * leftBox.zoom;
await page.mouse.move(leftBox.vx, leftBox.vy);
await page.mouse.down();
for (let i = 1; i <= 6; i += 1) {
  await page.mouse.move(leftBox.vx + ((dropClientX - leftBox.vx) * i) / 6, leftBox.vy);
  await wait(30);
}
await page.mouse.up();
await wait(400);
const both = await page.evaluate(() => (window.__pixexls.store.doc.guides || []).map((g) => `${g.axis}:${g.pos}`));
check('والسحب من المسطرة الشمال بيعمل دليل رأسي', both.length === 2 && both.some((g) => g.startsWith('x:') && Math.abs(Number(g.split(':')[1]) - 420) <= 2),
  both.join(','));

// the rulers follow zoom: labels change with the tick step, and the artwork marks move
const zoomed = await page.evaluate(async () => {
  const { store, view } = window.__pixexls;
  const h = document.getElementById('ruler-h');
  const sum = (d) => { let n = 0; for (let i = 0; i < d.length; i += 97) n = (n + d[i] * (i % 31)) % 1e9; return n; };
  const zoomBefore = store.view.zoom;
  const before = sum(h.getContext('2d').getImageData(0, 0, h.width, h.height).data);
  view.zoomAt(2.2);
  await new Promise((r) => setTimeout(r, 600));
  const after = sum(h.getContext('2d').getImageData(0, 0, h.width, h.height).data);
  return { changed: before !== after, step: view.rulerStep ? view.rulerStep(store.view.zoom) : null, zoomBefore, zoomAfter: store.view.zoom };
});
check('المسطرة بتتحدّث مع التكبير', zoomed.changed === true, `step=${zoomed.step}`);

// the toggle hides them and stops the drag-out
await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(600);
await page.evaluate(() => document.querySelector('#doc-rulers').click());
await wait(400);
const hidden = await page.evaluate(() => ({
  hidden: document.getElementById('ruler-h').classList.contains('hidden'),
  flag: window.__pixexls.store.rulers
}));
check('زرار «مساطر» بيخفيها', hidden.hidden === true && hidden.flag === false, JSON.stringify(hidden));

await page.evaluate(() => document.querySelector('#doc-rulers').click());
await wait(400);
const shown = await page.evaluate(() => !document.getElementById('ruler-h').classList.contains('hidden'));
check('وبيرجّعها تاني', shown === true, String(shown));

await page.evaluate(() => window.__pixexls.ui.closeSheet?.());
await wait(400);
await page.screenshot({ path: '/downloads/rulers-205.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
