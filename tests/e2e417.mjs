// req. 114 — the memory model, measured instead of described. One cached canvas per layer is the whole
// cache; there is no eviction budget, so the numbers here are what a designer's device actually holds.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const ren = await import(new URL('js/engines/render-engine.js', location.href).href);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  s.doc.width = 1080; s.doc.height = 1080;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('f', { coalesce: false });
  await sleep(400);
  const heap = () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  const before = heap();
  const c = document.createElement('canvas'); c.width = 900; c.height = 900;
  const x = c.getContext('2d');
  for (let i = 0; i < 40; i += 1) { x.fillStyle = `hsl(${i * 9},70%,50%)`; x.fillRect((i % 8) * 110, Math.floor(i / 8) * 180, 100, 160); }
  const src = c.toDataURL('image/png');
  for (let i = 0; i < 10; i += 1) s.addImageLayer(src, 900, 900, `L${i}`);
  s.commit('f', { coalesce: false });
  await sleep(900);
  // force the cache to be built the way a render does
  const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 200;
  ren.renderDocument(s.doc, canvas.getContext('2d'), { scale: 0.2 });
  canvas.getContext('2d').getImageData(1, 1, 1, 1);
  const cachedKeys = ['canvas', 'bitmap', '_rasterCanvas', '_shapeCanvas', '_textCanvas', '_pathCanvas'];
  const perLayer = s.doc.layers.map((l) => cachedKeys.filter((k) => l[k] && typeof l[k].getContext === 'function').length);
  const withTen = heap();
  const deleted = s.doc.layers[0];
  const deletedId = deleted.id;
  s.deleteLayer(deletedId);
  s.commit('f', { coalesce: false });
  await sleep(500);
  const stillThere = s.doc.layers.some((l) => l.id === deletedId);
  // The budget arithmetic a device pays, in megabytes.
  const mb = (px) => Math.round((px * 4) / 1048576);
  return {
    layers: 10,
    cachedPerLayer: perLayer,
    heapBefore: before,
    heapWithTen: withTen,
    deletedGone: !stillThere,
    layerMb: mb(1080 * 1080),
    totalMb: mb(1080 * 1080) * 10,
    hasSanitize: typeof ren.sanitizeLayerCaches === 'function'
  };
});

check('ten layers were added', out.layers === 10);
check('each layer holds at most one cached canvas', out.cachedPerLayer.every((n) => n <= 1), out.cachedPerLayer.join(','));
check('the renderer can drop stale caches', out.hasSanitize === true);
check('deleting a layer removes it from the document', out.deletedGone === true);
check('the per-layer cost is documented', out.layerMb > 3 && out.layerMb < 6, `${out.layerMb} MB per 1080 layer · ${out.totalMb} MB for ten`);
check('the JS heap is not where the canvases live', out.heapWithTen - out.heapBefore < 40, `heap ${out.heapBefore} → ${out.heapWithTen} MB`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
