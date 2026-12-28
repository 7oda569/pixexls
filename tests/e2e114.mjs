import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9s E2E: painting on a phone — a touch lands where the finger is, whatever the
// zoom and pixel ratio, and two-finger pinch changes the zoom.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile114-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(1200);

const geo = await page.evaluate(() => {
  const { store, ui } = window.__pixexls;
  store.newDocument({ name: 'touch', width: 1000, height: 1000, background: 'white' });
  store.setTool('brush');
  const c = [...document.querySelectorAll('canvas')].find((x) => x.width > 300);
  const r = c.getBoundingClientRect();
  return { left: r.left, top: r.top, w: r.width, h: r.height, zoom: store.zoom || store.view?.zoom || null, docW: store.doc.width };
});
check('الكانفس ظاهر على الموبايل', geo.w > 100 && geo.h > 100, `${Math.round(geo.w)}×${Math.round(geo.h)}`);

// tap the middle of the canvas with a touch
await page.touchscreen.tap(Math.round(geo.left + geo.w / 2), Math.round(geo.top + geo.h / 2));
await wait(600);
const stroke = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const layer = store.doc.layers.find((l) => l.type === 'raster' && (l.ops || []).length);
  if (!layer) return { ops: 0 };
  const op = layer.ops[layer.ops.length - 1];
  return { ops: layer.ops.length, first: op.points && op.points[0], count: op.points ? op.points.length : 0, layerW: layer.w };
});
check('لمسة واحدة بترسم خطوة', stroke.ops >= 1, JSON.stringify(stroke.first || stroke));
const expected = { x: geo.docW / 2, y: geo.docW / 2 };
const off = stroke.first ? Math.hypot(stroke.first.x - expected.x, stroke.first.y - expected.y) : 999;
check('والخطوة في مكان اللمسة (±٤٠ بكسل من النص)', off < 40, stroke.first ? `point ${Math.round(stroke.first.x)},${Math.round(stroke.first.y)} · بعد ${Math.round(off)}px` : 'no point');

// pinch zoom: two fingers apart should change the zoom level
const zoomBefore = await page.evaluate(() => window.__pixexls.store.view.zoom);
// The canvas listens to pointer events (mouse, finger, pen share one path), so a pinch
// is two pointers moving apart — not the Touch Events API.
// A real two-finger pinch through the DevTools protocol: synthetic PointerEvents cannot
// capture pointers, and the canvas needs real input to track the gesture.
const cdp = await page.createCDPSession();
const cx = geo.left + geo.w / 2, cy = geo.top + geo.h / 2;
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
  type, touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }))
});
await touch('touchStart', [[cx - 20, cy], [cx + 20, cy]]);
await touch('touchMove', [[cx - 45, cy], [cx + 45, cy]]);
await touch('touchMove', [[cx - 80, cy], [cx + 80, cy]]);
await touch('touchEnd', []);
await wait(500);
const zoomAfter = await page.evaluate(() => window.__pixexls.store.view.zoom);
check('قرصة بإصبعين بتكبّر', zoomAfter > zoomBefore, `${zoomBefore.toFixed(3)} → ${zoomAfter.toFixed(3)}`);
await page.screenshot({ path: 'tests/shots/1210-touch.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
