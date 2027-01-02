// Cross-engine consistency (233): what the screen draws and what the PNG export produces must be the same
// picture. If they drift, the designer approves one thing and ships another.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });
const out = await p.evaluate(async () => {
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const { flatten } = await import(new URL('js/engines/export-engine.js', location.href).href);
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'cx-1', name: 'مستطيل', type: 'shape', shape: 'rect', x: 50, y: 60, w: 300, h: 200, fill: '#c81d25', visible: true, opacity: 0.8, blend: 'normal' });
  s.doc.layers.push({ id: 'cx-2', name: 'عنوان', type: 'text', text: 'بيكسلز', x: 90, y: 320, w: 420, h: 90, size: 46, color: '#f4f6fa', visible: true, opacity: 1, blend: 'normal' });
  s.commit('cross-engine', { coalesce: false });
  const W = s.doc.width, H = s.doc.height;
  const a = document.createElement('canvas'); a.width = W; a.height = H;
  renderDocument(s.doc, a.getContext('2d', { willReadFrequently: true }), { scale: 1, withBackground: false });
  const exp = flatten(s.doc, { opaque: false, scale: 1 });
  const b2 = document.createElement('canvas'); b2.width = W; b2.height = H;
  b2.getContext('2d').drawImage(exp, 0, 0, W, H);
  const da = a.getContext('2d').getImageData(0, 0, W, H).data;
  const db = b2.getContext('2d').getImageData(0, 0, W, H).data;
  let diff = 0; let big = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
    if (d > 0) diff += 1;
    if (d > 24) big += 1;
  }
  return { total: da.length / 4, diff, big, pct: Math.round((diff / (da.length / 4)) * 1000) / 10 };
});
check('١ · الشاشة والتصدير بيرسموا نفس الحاجة', out.big === 0, `${out.diff} بكسل مختلف من ${out.total} (${out.pct}٪) · فرق واضح في ${out.big}`);
check('٢ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
