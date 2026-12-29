// Dragging a guide on the canvas with the move tool: grab the line, move it, drop it outside to
// delete it — and a layer drag must still work with guides standing around.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile204-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

// clean document, move tool, one guide at x = 300
const setup = await page.evaluate(() => {
  const { store, view } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.doc.guides = [];
  store.setTool('move');
  view.fit();
  const g = store.addGuide('x', 300);
  const rect = document.getElementById('canvas-wrap').getBoundingClientRect();
  const zoom = store.view.zoom;
  return {
    id: g.id, pos: g.pos, zoom,
    toClient: { left: rect.left, top: rect.top },
    mid: { x: rect.left + 300 * zoom, y: rect.top + 300 * zoom }
  };
});
check('الدليل اتحط عند ٣٠٠', setup.pos === 300, String(setup.pos));

// drag the guide from x=300 to x=520
const target = { x: setup.toClient.left + 520 * setup.zoom, y: setup.toClient.top + 300 * setup.zoom };
await page.mouse.move(setup.mid.x, setup.mid.y);
await page.mouse.down();
for (let i = 1; i <= 8; i += 1) {
  await page.mouse.move(setup.mid.x + ((target.x - setup.mid.x) * i) / 8, setup.mid.y);
  await wait(25);
}
await page.mouse.up();
await wait(400);
const dragged = await page.evaluate(() => ({
  pos: window.__pixexls.store.doc.guides[0]?.pos,
  count: (window.__pixexls.store.doc.guides || []).length
}));
check('سحب الدليل حرّكه لمكانه الجديد', dragged.count === 1 && Math.abs(dragged.pos - 520) <= 1, `x=${dragged.pos}`);

// one undo step for the whole drag
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await wait(500);
const undone = await page.evaluate(() => window.__pixexls.store.doc.guides[0]?.pos);
check('تراجع واحد بيرجّع الدليل لمكانه الأول', Math.abs(undone - 300) <= 1, `x=${undone}`);

// dropping the guide outside the artwork removes it
const before = await page.evaluate(() => (window.__pixexls.store.doc.guides || []).length);
const from = { x: setup.toClient.left + 300 * setup.zoom, y: setup.toClient.top + 300 * setup.zoom };
const outside = { x: setup.toClient.left - 60, y: from.y };
await page.mouse.move(from.x, from.y);
await page.mouse.down();
for (let i = 1; i <= 6; i += 1) {
  await page.mouse.move(from.x + ((outside.x - from.x) * i) / 6, from.y);
  await wait(25);
}
await page.mouse.up();
await wait(400);
const afterDrop = await page.evaluate(() => (window.__pixexls.store.doc.guides || []).length);
check('سحب الدليل برّه اللوحة بيشيله', before === 1 && afterDrop === 0, `${before} → ${afterDrop}`);

// a layer drag still moves the layer, with a guide standing at x=300
const layerDrag = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.addGuide('x', 300);
  const layer = store.addLayer('shape', { shape: 'rect', name: 'مربع', x: 600, y: 300, w: 120, h: 120 });
  store.setActiveLayer(layer.id);
  return { id: layer.id, x: layer.x, y: layer.y, guides: store.doc.guides.length };
});
const rect = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { left: r.left, top: r.top, zoom: window.__pixexls.store.view.zoom };
});
const startPt = { x: rect.left + 660 * rect.zoom, y: rect.top + 360 * rect.zoom };
await page.mouse.move(startPt.x, startPt.y);
await page.mouse.down();
for (let i = 1; i <= 8; i += 1) {
  await page.mouse.move(startPt.x + i * 6, startPt.y + i * 3);
  await wait(25);
}
await page.mouse.up();
await wait(400);
const moved = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { x: l.x, y: l.y, guides: (window.__pixexls.store.doc.guides || []).length };
}, layerDrag.id);
check('سحب الطبقة لسه شغال والأدلة واقفة مكانها', moved.x !== layerDrag.x || moved.y !== layerDrag.y,
  `${layerDrag.x},${layerDrag.y} → ${Math.round(moved.x)},${Math.round(moved.y)} · ${moved.guides} دليل`);

await page.screenshot({ path: '/downloads/guides-drag-204.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
