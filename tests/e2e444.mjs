// A performance gate on the paths the person actually feels: drawing into a heavy design, and the
// exports they wait for. Every number comes from the browser's own clock. The drawing probe sends one
// point per animation frame — sending a thousand points in one task measures the backlog, not the
// frame, and that mistake already produced a fake "9 seconds per frame" once.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2600));
await p.evaluate(() => { const x = document.querySelector('#fr-close, #first-run button'); if (x) x.click(); });

const out = await p.evaluate(async () => {
  const ex = await import('./js/engines/export-engine.js');
  const ar = await import('./js/engines/arabic-type.js');
  const st = window.__pixexls.store;
  const frame = () => new Promise((res) => requestAnimationFrame(() => res(performance.now())));
  const q = (arr, x) => Math.round(arr[Math.floor(arr.length * x)] * 10) / 10;

  const makeLayers = (n) => {
    const list = [];
    for (let i = 0; i < n; i += 1) {
      if (i % 5 === 4) list.push({ id: `t${i}`, type: 'text', x: 60 + i, y: 40 * i, w: 900, h: 90, size: 48, color: '#123', text: `نص عربي في تصميم تقيل ${i}`, visible: true, name: `نص ${i}` });
      else list.push({ id: `s${i}`, type: 'shape', x: (i * 37) % 900, y: (i * 53) % 900, w: 260, h: 200, fill: ['#e23', '#2a7', '#25a', '#fa0', '#a2f'][i % 5], visible: true, name: `شكل ${i}` });
    }
    return list;
  };
  const flattenMs = (layers) => {
    const doc = { width: 1080, height: 1080, layers };
    const t0 = performance.now();
    ex.flatten(doc);
    return Math.round((performance.now() - t0) * 10) / 10;
  };

  const one = makeLayers(1);
  const many = makeLayers(25);
  const flat1 = flattenMs(one);
  const flat25 = flattenMs(many);

  const doc = { width: 1080, height: 1080, layers: many };
  const exportMs = async (fn) => { const t0 = performance.now(); await fn(); return Math.round(performance.now() - t0); };
  const pngMs = await exportMs(() => ex.exportImage(doc, 'png'));
  const pdfMs = await exportMs(() => ex.exportPdf(doc));
  const psdMs = await exportMs(() => ex.exportPsd(doc));

  const measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = '32px sans-serif';
  const t0 = performance.now();
  ar.wrapLines('التايبوغرافي العربي هو بطل الكادر ومساحة سلبية كفاية. '.repeat(20), 800, (s) => measureCtx.measureText(s).width);
  const wrapMs = Math.round(performance.now() - t0);

  // Now the real editor: 26 layers in the live document, then a finger stroke paced one point a frame.
  st.doc.layers.push(...many);
  st.bus.emit('doc:changed', { reason: 'perf-gate' });
  await frame();
  st.tool = 'brush';
  st.toolSettings = st.toolSettings || {};
  st.toolSettings.brush = { size: 26, hardness: 0.8, opacity: 1, color: '#111' };
  const cv = document.querySelector('#view');
  const r = cv.getBoundingClientRect();
  const fire = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: type === 'pointerup' ? 0 : 1, clientX: r.x + (x / 1080) * r.width, clientY: r.y + (y / 1080) * r.height }));
  const intervals = [];
  fire('pointerdown', 120, 300);
  let last = await frame();
  for (let i = 1; i <= 80; i += 1) {
    fire('pointermove', 120 + i * 9, 300 + Math.sin(i / 5) * 50);
    const now = await frame();
    intervals.push(now - last);
    last = now;
  }
  fire('pointerup', 850, 300);
  await frame();
  intervals.sort((a, b2) => a - b2);
  const ctx = cv.getContext('2d');
  const data = ctx.getImageData(0, 0, 1080, 1080).data;
  let inked = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) inked += 1;

  return {
    flat1, flat25, pngMs, pdfMs, psdMs, wrapMs,
    layers: st.doc.layers.length,
    frameMedian: q(intervals, 0.5), frameP95: q(intervals, 0.95), frameMax: Math.round(intervals[intervals.length - 1]),
    over33: intervals.filter((x) => x > 33).length, frames: intervals.length,
    inked
  };
});

check('the editor holds the heavy document it was given', out.layers >= 26, `${out.layers} layers`);
check('drawing stays at a phone frame rate with 26 layers', out.frameMedian <= 20, `${out.frameMedian}ms median · p95 ${out.frameP95}ms · ${out.frames} frames`);
check('no frame stalls long enough to feel', out.over33 <= 2, `${out.over33} frames over 33ms (max ${out.frameMax}ms)`);
check('the stroke actually painted', out.inked > 2000, `${out.inked} inked pixels`);
check('flattening 26 layers stays under two frames', out.flat25 < 34, `1 layer ${out.flat1}ms · 26 layers ${out.flat25}ms`);
check('a PNG of 26 layers comes out quickly', out.pngMs < 300, `${out.pngMs}ms`);
check('a PDF of 26 layers comes out quickly', out.pdfMs < 800, `${out.pdfMs}ms`);
check('a PSD of 26 layers comes out quickly', out.psdMs < 1500, `${out.psdMs}ms`);
check('wrapping 20 Arabic lines is instant', out.wrapMs < 100, `${out.wrapMs}ms`);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
