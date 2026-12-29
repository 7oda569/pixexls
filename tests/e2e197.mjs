// Dragging one layer row must be a plain swap, with a mouse and with a finger: the list is shown
// top-first while doc.layers is bottom-first, and getting that mapping wrong inverts the stack.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile197-')), protocolTimeout: 180000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

const run = async (label, pointerType, viewport) => {
  await page.setViewport(viewport);
  await page.goto('about:blank');
  await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
  await wait(900);
  const before = await page.evaluate(async () => {
    const { store } = window.__pixexls;
    // the autosave brings the previous run's document back, so start from an empty stack
    for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
    for (const name of ['أ', 'ب', 'ج']) store.addLayer('shape', { shape: 'rect', name });
    window.__pixexls.ui.openSheet('layers');
    await new Promise((r) => setTimeout(r, 700));
    return store.doc.layers.map((l) => l.name).join(',');
  });
  // Real input, not synthetic events: a mouse drag for the desktop case and real touch points
  // (CDP Input.dispatchTouchEvent) for the phone case, so the pointer type is genuinely touch.
  const rects = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#sheet-body .layer-item')];
    rows[1].scrollIntoView({ block: 'center' });
    const h = rows[0].querySelector('[data-drag]').getBoundingClientRect();
    const t = rows[1].getBoundingClientRect();
    return { from: { x: h.x + h.width / 2, y: h.y + h.height / 2 }, to: { x: t.x + t.width / 2, y: t.y + t.height - 8 } };
  });
  const client = await page.target().createCDPSession();
  const steps = 8;
  if (pointerType === 'touch') {
    const pt = (x, y) => [{ x: Math.round(x), y: Math.round(y), radiusX: 6, radiusY: 6, force: 1, id: 1 }];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(rects.from.x, rects.from.y) });
    for (let i = 1; i <= steps; i += 1) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(rects.from.x, rects.from.y + ((rects.to.y - rects.from.y) * i) / steps) });
      await wait(30);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(rects.from.x, rects.from.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i += 1) {
      await page.mouse.move(rects.from.x, rects.from.y + ((rects.to.y - rects.from.y) * i) / steps);
      await wait(25);
    }
    await page.mouse.up();
  }
  await wait(600);
  const after = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.name).join(','));
  const b = before.split(',');
  const a = after.split(',');
  const firstDiff = b.findIndex((x, i) => x !== a[i]);
  const isSwap = b.length === a.length && firstDiff >= 0
    && a[firstDiff] === b[firstDiff + 1] && a[firstDiff + 1] === b[firstDiff]
    && b.slice(0, firstDiff).join() === a.slice(0, firstDiff).join()
    && b.slice(firstDiff + 2).join() === a.slice(firstDiff + 2).join();
  check(`سحب بال${label}: تبديل بسيط (مش عكس الستاك)`, isSwap, `${before} → ${after}`);
};

await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(800);

// The invariant first: the list's own order must survive a round trip, and a known permutation
// must produce exactly the expected document order. This is what catches a double reverse.
const invariant = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  for (const name of ['١', '٢', '٣', '٤']) store.addLayer('shape', { shape: 'rect', name });
  const ids = store.doc.layers.map((l) => l.id);
  const topFirst = [...ids].reverse();
  const before = ids.join(',');
  store.setLayerOrder(topFirst);            // identical order, top-first
  const same = store.doc.layers.map((l) => l.id).join(',') === before;
  const t = [...store.doc.layers].reverse().map((l) => l.id);
  const moved = [t[1], t[0], ...t.slice(2)];
  store.setLayerOrder(moved);
  const after = store.doc.layers.map((l) => l.id);
  const expected = [...moved].reverse();
  return { same, exact: after.join(',') === expected.join(','), expected: expected.join(','), got: after.join(',') };
});
check('setLayerOrder(getLayerOrder()) = no-op بالظبط', invariant.same, String(invariant.same));
check('سحب خطوة واحدة = الترتيب المتوقع بالحرف', invariant.exact, invariant.exact ? 'مطابق' : `${invariant.got} ≠ ${invariant.expected}`);

await run('ماوس', 'mouse', { width: 1440, height: 900 });
await run('لمس على موبايل', 'touch', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/downloads/layers-touch-140.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
