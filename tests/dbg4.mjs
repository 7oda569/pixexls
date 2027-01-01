import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto('http://127.0.0.1:8124/', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const store = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 400; c.height = 1600;
  const x = c.getContext('2d');
  for (let i = 0; i < 1600; i += 40) { x.fillStyle = `hsl(${i % 360},70%,50%)`; x.fillRect(0, i, 400, 40); }
  const l = store.addImageLayer(c.toDataURL('image/png'), 400, 1600, 'طويل');
  l.y = 300; store.commit('setup', { coalesce: false }); await w(800);
  const clean = await import('/js/engines/psd-clean.js');
  const look = await import('/js/engines/psd-look.js');
  const plan = clean.analyseCleanup(store.doc);
  const out = clean.applyCleanup(store.doc, plan, { dropHidden: false, shrinkSmart: false });
  const before = out.layers.find((z) => z.name === 'طويل');
  const orig = store.doc.layers.find((z) => z.name === 'طويل');
  const info = (z) => ({ w: z.w, h: z.h, x: z.x, y: z.y, canvas: z.canvas ? `${z.canvas.width}x${z.canvas.height}` : null, ops: (z.ops || []).map((o) => ({ t: o.type, x: o.x, y: o.y, w: o.w, h: o.h })) });
  const fpB = look.lookFingerprint(store.doc);
  const cand = { ...store.doc, layers: out.layers };
  const fpA = look.lookFingerprint(cand);
  // and after assigning into the store for real
  store.doc.layers = out.layers; store.commit('psd-clean', { coalesce: false }); await w(500);
  const fpC = look.lookFingerprint(store.doc);
  const lc = out.layers.find((z) => z.name === 'طويل');
  let canvasStats = null;
  if (lc.canvas) { const d = lc.canvas.getContext('2d').getImageData(0, 0, lc.canvas.width, lc.canvas.height).data; let nz = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) nz += 1; canvasStats = { w: lc.canvas.width, h: lc.canvas.height, opaque: nz }; }
  return { orig: info(orig), cropped: info(before), fpB: { ok: fpB.ok, blank: fpB.blank }, fpA: { ok: fpA.ok, blank: fpA.blank }, fpC: { ok: fpC.ok, blank: fpC.blank }, sameArr: out.layers === store.doc.layers, canvasStats };
});
console.log(JSON.stringify(out).slice(0, 1400));
await b.close();
