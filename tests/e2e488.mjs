// A heavy project (237): twenty full-size pictures, not shapes. This is the case a designer actually hits,
// so the frame numbers here are the ones that matter — both ends stated: 20 pictures at 1024×1024.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  // Twenty pictures with real pixels in them: a gradient plus noise, so nothing is trivially cached.
  const make = (seed) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1024, 1024);
    g.addColorStop(0, `hsl(${seed % 360} 70% 45%)`); g.addColorStop(1, `hsl(${(seed * 7) % 360} 70% 25%)`);
    x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4000; i += 1) {
      x.fillStyle = `rgba(255,255,255,${(i % 20) / 100})`;
      x.fillRect((i * 37) % 1024, (i * 53) % 1024, 6, 6);
    }
    return c.toDataURL('image/png');
  };
  const t0 = performance.now();
  for (let i = 0; i < 20; i += 1) {
    const src = make(i + 1);
    if (s.addImageLayer) s.addImageLayer(src, `صورة ${i}`);
    else s.doc.layers.push({ id: `img-${i}`, name: `صورة ${i}`, type: 'image', src, x: 0, y: 0, w: 1024, h: 1024, visible: true, opacity: 1, blend: 'normal' });
    s.commit('heavy-add', { coalesce: false });
    if (i % 5 === 0) await w(40);
  }
  const addMs = Math.round(performance.now() - t0);
  await w(1200);
  const frames = [];
  let last = performance.now();
  const zoom = s.view.zoom || 1;
  for (let i = 0; i < 60; i += 1) {
    s.view.zoom = zoom * (1 + Math.sin(i / 8) * 0.06);
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => requestAnimationFrame(() => r()));
    const now = performance.now(); frames.push(now - last); last = now;
  }
  frames.sort((a, b2) => a - b2);
  const at = (q) => Math.round(frames[Math.floor(frames.length * q)] * 10) / 10;
  return { layers: s.doc.layers.length, addMs, p50: at(0.5), p95: at(0.95), worst: Math.round(frames[frames.length - 1] * 10) / 10 };
});
console.log(JSON.stringify(out));
check('١ · عشرين صورة كاملة اتضافوا', out.layers >= 21, `${out.layers} طبقة في ${out.addMs}ms`);
check('٢ · الإطار المتوسط تحت ٣٣ مللي', out.p50 < 33, `متوسط ${out.p50}ms`);
check('٣ · والشريحة ٩٥٪ تحت ٦٦ مللي', out.p95 < 66, `p95 ${out.p95}ms · أسوأ ${out.worst}ms`);
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
