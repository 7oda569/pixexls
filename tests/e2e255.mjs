// Resize round-trip (req. 49): changing the artboard size and coming back must restore the artwork to
// the exact pixel it was, and one undo must put the canvas and its content back together.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const setup = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  store.newDocument({ name: 'مقاسات', width: 1080, height: 1080, background: 'transparent' });
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const l = store.addLayer('shape', { name: `شكل ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 60, y: 40 + i * 80, w: 648, h: 270, fill: ['#ff3b30', '#34c759', '#0a84ff'][i] }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector('#slx-modes [data-mode="row"]').click();
  document.querySelector('#slx-gap').value = '40';
  document.querySelector('#slx-pad').value = '40';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  shell.ui.closeSheet?.();
  const snap = () => ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return { id, x: l.x, y: l.y, w: l.w, h: l.h }; });
  return { ids, arranged: snap(), docW: store.doc.width, docH: store.doc.height };
});
check('التخطيط اتطبق على ١٠٨٠×١٠٨٠', setup.arranged.length === 3 && setup.arranged.every((r) => r.w > 0), JSON.stringify(setup.arranged.map((r) => [r.x, r.y, r.w, r.h])));

const roundTrip = await page.evaluate(({ ids, arranged }) => {
  const { store } = window.__pixexls;
  const snap = () => ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return { x: l.x, y: l.y, w: l.w, h: l.h }; });
  const sizes = [
    [9000, 1200],
    [600, 1600],
    [1080, 1080]
  ];
  const steps = [];
  for (const [w, h] of sizes) {
    store.resizeCanvas(w, h);
    steps.push({ size: `${w}×${h}`, boxes: snap(), right: Math.max(...snap().map((b) => b.x + b.w)) });
  }
  return { steps, back: snap(), docW: store.doc.width, docH: store.doc.height };
}, setup);

const same = (a, b) => a.every((r, i) => r.x === b[i].x && r.y === b[i].y && r.w === b[i].w && r.h === b[i].h);
check('الرجوع لـ١٠٨٠×١٠٨٠ بيرجّع المقاسات بالبكسل', same(roundTrip.back, setup.arranged), JSON.stringify({ back: roundTrip.back, was: setup.arranged }));
check('ولا مرة خرجت بره الكادر في الرحلات', roundTrip.steps.every((s) => s.right <= Number(s.size.split('×')[0]) + 1), JSON.stringify(roundTrip.steps.map((s) => [s.size, Math.round(s.right)])));
const ratios = roundTrip.steps.map((s) => {
  const [w, h] = s.size.split('×').map(Number);
  return s.boxes.map((b) => Math.round((b.w / b.h) * 100) / 100);
});
check('النسبة بين العرض والطول ما اتغيّرتش (تحجيم متساوي)', ratios.every((r) => r.every((v) => Math.abs(v - 648 / 270) < 0.02)), JSON.stringify(ratios));

const undo = await page.evaluate(({ ids, arranged }) => {
  const { store } = window.__pixexls;
  store.resizeCanvas(1440, 900);
  const afterResize = { w: store.doc.width, h: store.doc.height, boxes: ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y, l.w, l.h]; }) };
  store.undo();
  const afterUndo = { w: store.doc.width, h: store.doc.height, boxes: ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y, l.w, l.h]; }) };
  return { afterResize, afterUndo, arranged };
}, setup);
check('تراجع واحد بيرجّع الكانفس والمحتوى مع بعض', undo.afterUndo.w === 1080 && undo.afterUndo.h === 1080 && JSON.stringify(undo.afterUndo.boxes) === JSON.stringify(undo.arranged.map((r) => [r.x, r.y, r.w, r.h])), JSON.stringify({ canvas: [undo.afterUndo.w, undo.afterUndo.h], boxes: undo.afterUndo.boxes }));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.screenshot({ path: '/tmp/e2e255-resize.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
