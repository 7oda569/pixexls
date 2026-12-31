// req. 356 — a performance guard, not a one-off measurement. Three numbers a person feels: the frame the
// canvas draws, the stroke they make, and the export they wait for. Thresholds are generous on purpose:
// this test is here to catch a 5x regression, not to police a millisecond.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const nums = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const ren = await import(new URL('js/engines/render-engine.js', location.href).href);
  const exp = await import(new URL('js/engines/export-engine.js', location.href).href);
  s.doc.width = 1080; s.doc.height = 1080;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const c = document.createElement('canvas'); c.width = 300; c.height = 300;
  const x = c.getContext('2d'); x.fillStyle = '#7c3aed'; x.fillRect(20, 20, 200, 200);
  const src = c.toDataURL('image/png');
  for (let i = 0; i < 8; i += 1) s.addImageLayer(src, 300, 300, `L${i}`);
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 500));

  // A frame: draw the document into a 1080 canvas and read one pixel so the work cannot be deferred.
  const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const times = [];
  for (let i = 0; i < 6; i += 1) {
    const t0 = performance.now();
    ren.renderDocument(s.doc, ctx, { scale: 1 });
    ctx.getImageData(1, 1, 1, 1);
    times.push(performance.now() - t0);
  }
  times.sort((a, b2) => a - b2);
  const frame = times[Math.floor(times.length / 2)];

  const t1 = performance.now();
  const flat = exp.flatten(s.doc);
  flat.getContext('2d').getImageData(1, 1, 1, 1);
  const exportMs = performance.now() - t1;

  const t2 = performance.now();
  const png = flat.toDataURL('image/png');
  const pngMs = performance.now() - t2;

  return { layers: s.doc.layers.length, frame: Math.round(frame * 10) / 10, exportMs: Math.round(exportMs), pngMs: Math.round(pngMs), pngBytes: Math.round(png.length / 1024) };
});

check('eight layers are on the document', nums.layers === 8, `${nums.layers} layers`);
check('a 1080 frame draws under 16ms', nums.frame < 16, `${nums.frame} ms per frame (median of 6)`);
check('flattening 1080 stays under 1500ms', nums.exportMs < 1500, `${nums.exportMs} ms`);
check('encoding the PNG stays under 3000ms', nums.pngMs < 3000, `${nums.pngMs} ms · ${nums.pngBytes} KB`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
