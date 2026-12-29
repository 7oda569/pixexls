// Grow/shrink a selection by pixels, on a shape with a reflex corner (an L). The old code moved
// every vertex along its outward bisector, which is only correct for convex shapes: at the inner
// corner the two moved edges cross and the selection loses area the user asked to keep. The new
// path rasterises, takes an exact Euclidean distance transform and chains the boundary back, so the
// area has to match Steiner's formula  area + perimeter*d + π*d².
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile199-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1200);

// One helper inside the page: build the L, morph it, and measure the rasterised area of whatever
// path the selection holds — measured at document resolution, so zoom never enters the numbers.
const probe = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const sel = store.selection;
  const measure = (p, w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fill(p);
    const d = ctx.getImageData(0, 0, w, h).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n += 1;
    return n;
  };
  const buildL = () => {
    const p = new Path2D();
    p.moveTo(100, 100); p.lineTo(500, 100); p.lineTo(500, 300);
    p.lineTo(300, 300); p.lineTo(300, 500); p.lineTo(100, 500);
    p.closePath();
    sel.path = p; sel.active = true; sel.mode = 'lasso'; sel.previous = null;
    sel.points = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 300 }, { x: 300, y: 300 }, { x: 300, y: 500 }, { x: 100, y: 500 }];
    sel.bounds = { x: 100, y: 100, w: 400, h: 400 };
    sel.rev += 1;
  };
  const W = store.doc.width, H = store.doc.height;

  buildL();
  const base = measure(sel.path, W, H);

  buildL();
  const growRes = store.expandSelection(8);
  const grown = measure(sel.path, W, H);
  // the point that proves the reflex corner survived: 7px diagonally outside the inner corner
  const ctxProbe = document.createElement('canvas').getContext('2d');
  const reflexIn = ctxProbe.isPointInPath(sel.path, 296, 296);
  const outsideFar = ctxProbe.isPointInPath(sel.path, 200, 200);
  const boundsAfter = { ...sel.bounds };

  buildL();
  const shrinkRes = store.expandSelection(-8);
  const shrunk = measure(sel.path, W, H);

  // a plain rectangle still takes the exact arithmetic path
  const rp = new Path2D();
  rp.rect(100, 100, 200, 200);
  sel.path = rp; sel.active = true; sel.mode = 'rect'; sel.previous = null;
  sel.bounds = { x: 100, y: 100, w: 200, h: 200 };
  store.expandSelection(10);
  const rectGrown = { ...sel.bounds };

  // shrinking past the shape's thickness must empty the selection, not invert it
  buildL();
  const tooSmall = store.expandSelection(-400);

  return {
    base, grown, shrunk, reflexIn, outsideFar, boundsAfter, rectGrown, growRes, shrinkRes, tooSmall,
    activeAfterTooSmall: sel.active
  };
});

const wantGrown = 120000 + 1600 * 8 + Math.PI * 64;
check('مساحة L الأصلية ١٢٠٠٠٠', Math.abs(probe.base - 120000) < 400, `${probe.base} px`);
check('L + ٨px = صيغة شتاينر (A + P·d + πd²)', Math.abs(probe.grown - wantGrown) <= wantGrown * 0.02,
  `${probe.grown} مقابل ${Math.round(wantGrown)}`);
check('الركن الداخلي (المقعّر) فضل جوه التحديد', probe.reflexIn === true, String(probe.reflexIn));
check('نقطة بره الشكل الأصلي بقت جوه بعد التوسيع', probe.outsideFar === true, String(probe.outsideFar));
check('التوسيع بيرجّع ok', probe.growRes?.ok === true, JSON.stringify(probe.growRes));
check('الحدود اتوسّعت ٨px من كل ناحية', probe.boundsAfter.x === 92 && probe.boundsAfter.y === 92
  && probe.boundsAfter.w === 416 && probe.boundsAfter.h === 416, JSON.stringify(probe.boundsAfter));
check('L − ٨px صغّر المساحة فعلًا', probe.shrunk < probe.base * 0.95 && probe.shrunk > 0, `${probe.base} → ${probe.shrunk}`);
check('مستطيل + ١٠px = الحدود بالحرف', probe.rectGrown.w === 220 && probe.rectGrown.h === 220 && probe.rectGrown.x === 90,
  JSON.stringify(probe.rectGrown));
check('تضييق أكبر من الشكل بيقفل التحديد بسبب صريح', probe.tooSmall?.ok === false && probe.tooSmall?.reason === 'selectionTooSmall',
  JSON.stringify(probe.tooSmall));

// Visual: fill the grown L so the shape (and its reflex corner) is on screen, with the ants on top.
await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const sel = store.selection;
  const p = new Path2D();
  p.moveTo(100, 100); p.lineTo(500, 100); p.lineTo(500, 300);
  p.lineTo(300, 300); p.lineTo(300, 500); p.lineTo(100, 500);
  p.closePath();
  sel.path = p; sel.active = true; sel.mode = 'lasso'; sel.previous = null;
  sel.bounds = { x: 100, y: 100, w: 400, h: 400 };
  sel.rev += 1;
  store.expandSelection(24);
  store.addLayer('raster', { name: 'L' });
  store.fillSelection?.('#e0417a');
  await new Promise((r) => setTimeout(r, 400));
});
await wait(600);
await page.screenshot({ path: '/downloads/selection-morph-199.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
