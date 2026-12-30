// Undo after a crop must bring the drawing back with the size, not just the size.
// Reported live: crop 1080x1080 -> 437x504, undo restored 1080x1080 but the canvas kept
// 6,056 painted pixels instead of 597,710 and redo did nothing.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2200));

const painted = () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 10 || d[i+1] > 10 || d[i+2] > 10) n++;
  return { w: cv.width, h: cv.height, painted: n };
});

// A design with real content: a filled shape layer.
const built = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 300; layer.y = 300; layer.w = 480; layer.h = 480;
  layer.fill = '#e11d48'; layer.shape = 'rect';
  layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
  window.__pixexls.bus.emit('doc:changed', s.doc);
  window.__pixexls.bus.emit('doc:loaded', s.doc);
  return { layers: s.doc.layers.length, w: s.doc.width };
});
check('design built with content', built.layers >= 1 && built.w === 1080, JSON.stringify(built));
await new Promise(r => setTimeout(r, 700));
const before = await painted();
check('canvas paints the design before crop', before.painted > 2000, JSON.stringify(before));

const crop = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.selection.begin('rect', { x: 320, y: 320 });
  s.selection.update({ x: 757, y: 824 });
  s.selection.finish();
  const r = s.cropToSelection();
  return { ok: r.ok, w: s.doc.width, h: s.doc.height };
});
check('crop runs', crop.ok === true, JSON.stringify(crop));
await new Promise(r => setTimeout(r, 700));
const afterCrop = await painted();
check('canvas repaints after crop', afterCrop.painted > 1000, JSON.stringify(afterCrop));

const undone = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const ok = s.undo();
  return { ok, w: s.doc.width, h: s.doc.height, layers: s.doc.layers.length };
});
check('undo restores the document size', undone.ok && undone.w === 1080 && undone.h === 1080, JSON.stringify(undone));
await new Promise(r => setTimeout(r, 800));
const afterUndo = await painted();
check('undo restores the pixels', afterUndo.painted > before.painted * 0.9,
  `before ${before.painted} · after undo ${afterUndo.painted}`);
check('undo keeps the layers', undone.layers === built.layers, `${built.layers} -> ${undone.layers}`);

const redone = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const ok = s.redo();
  return { ok, w: s.doc.width, h: s.doc.height };
});
check('redo re-applies the crop', redone.ok === true && redone.w === 437, JSON.stringify(redone));
await new Promise(r => setTimeout(r, 600));
const afterRedo = await painted();
check('redo paints the cropped design', afterRedo.painted > 1000, JSON.stringify(afterRedo));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
