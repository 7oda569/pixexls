// Safe-zone band edges snap like canvas edges do: a headline parked near the band edge lands on it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile212-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const setup = await page.evaluate(async () => {
  const { store, view } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.doc.guides = [];
  store.setSafeZone({ id: 'story', name: 'ستوري', top: 250, bottom: 340, side: 0 });
  store.setTool('move');
  view.fit();
  const layer = store.addLayer('shape', { shape: 'rect', name: 'عنوان', x: 200, y: 600, w: 400, h: 120 });
  const mod = await import(new URL('js/engines/guides-engine.js', document.baseURI).href);
  const doc = store.doc;
  const nearTop = mod.computeSnap(doc, { x: 300, y: 244, w: 400, h: 120 }, { excludeIds: [layer.id], threshold: 8, zone: store.safeZone });
  const farFromTop = mod.computeSnap(doc, { x: 300, y: 500, w: 400, h: 120 }, { excludeIds: [layer.id], threshold: 8, zone: store.safeZone });
  // put the layer's bottom edge 4px past the band's top edge: the bottom should snap onto it
  const nearBottom = mod.computeSnap(doc, { x: 300, y: doc.height - 340 - 124, w: 400, h: 120 }, { excludeIds: [layer.id], threshold: 8, zone: store.safeZone });
  return {
    layerId: layer.id,
    nearTop: { y: nearTop.y, zone: nearTop.guides.filter((g) => g.kind === 'zone').map((g) => g.value) },
    farFromTop: { y: farFromTop.y, zone: farFromTop.guides.filter((g) => g.kind === 'zone').length },
    nearBottom: { y: nearBottom.y, zone: nearBottom.guides.filter((g) => g.kind === 'zone').map((g) => g.value) },
    docH: doc.height
  };
});
check('طبقة فوق قريبة من شريط المنصة بتلزق على حد الشريط', setup.nearTop.y === 250 && setup.nearTop.zone.includes(250),
  `y=${setup.nearTop.y}`);
check('طبقة في النص الآمن مابتتلزقش بالشريط', setup.farFromTop.y === 500 && setup.farFromTop.zone === 0, `y=${setup.farFromTop.y}`);
check('والحد العلوي للشريط التحتاني بيلزق كمان', setup.nearBottom.y === setup.docH - 340 - 120 && setup.nearBottom.zone.includes(setup.docH - 340),
  `y=${setup.nearBottom.y} · حدود ${setup.nearBottom.zone.join(',')}`);

// with the zones off there is nothing to snap to
const off = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.setSafeZone(null);
  const mod = await import(new URL('js/engines/guides-engine.js', document.baseURI).href);
  const res = mod.computeSnap(store.doc, { x: 300, y: 244, w: 400, h: 120 }, { excludeIds: [], threshold: 8, zone: null });
  return { y: res.y, zone: res.guides.filter((g) => g.kind === 'zone').length };
});
check('من غير مناطق مفيش لزق على الشريط', off.y === 244 && off.zone === 0, `y=${off.y}`);

// a real drag: drop the layer near the band edge and it lands on it
await page.evaluate((id) => {
  const { store, view } = window.__pixexls;
  store.setSafeZone({ id: 'story', name: 'ستوري', top: 250, bottom: 340, side: 0 });
  const layer = store.doc.layers.find((l) => l.id === id);
  store.updateLayer(id, { y: 600 }, { label: 'setup', coalesce: false });
  view.fit();
}, setup.layerId);
await wait(400);
const rect = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { left: r.left, top: r.top, zoom: window.__pixexls.store.view.zoom };
});
const start = { x: rect.left + 400 * rect.zoom, y: rect.top + 660 * rect.zoom };
// the layer keeps the pointer delta, so aim the pointer so the layer's top lands 4px above the band
const targetY = rect.top + (660 - (600 - 246)) * rect.zoom;
await page.mouse.move(start.x, start.y);
await page.mouse.down();
for (let i = 1; i <= 8; i += 1) {
  await page.mouse.move(start.x, start.y + ((targetY - start.y) * i) / 8);
  await wait(30);
}
await page.mouse.up();
await wait(500);
const dragged = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return Math.round(l.y);
}, setup.layerId);
check('السحب بالماوس لزّق الطبقة على حد الشريط', Math.abs(dragged - 250) <= 1, `y=${dragged}`);

await page.screenshot({ path: '/downloads/zone-snap-212.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
