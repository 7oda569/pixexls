// Stress (357): 200 undo/redo pairs must leave the document exactly where it was. A history that drifts
// one edit per cycle is invisible for a minute and ruins an hour of work.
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
  const s = window.__pixexls.store;
  const snap = () => JSON.stringify(s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h, fill: l.fill, name: l.name })));
  for (let i = 0; i < 5; i += 1) {
    s.doc.layers.push({ id: `st-${i}`, name: `طبقة ${i}`, type: 'shape', shape: 'rect', x: i * 30, y: i * 20, w: 50, h: 40, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
    s.commit('stress-add', { coalesce: false });
  }
  const before = snap();
  const t0 = performance.now();
  let undone = 0; let redone = 0;
  for (let i = 0; i < 200; i += 1) {
    if (s.undo()) undone += 1;
    if (s.redo()) redone += 1;
  }
  const ms = Math.round(performance.now() - t0);
  const after = snap();
  return { same: before === after, undone, redone, ms, layers: s.doc.layers.length };
});
check('١ · ٢٠٠ تراجع و٢٠٠ إعادة اشتغلوا', out.undone > 0 && out.redone > 0, `${out.undone} تراجع · ${out.redone} إعادة · ${out.ms}ms`);
check('٢ · والمستند رجع زي ما كان بالظبط', out.same === true, `${out.layers} طبقة`);
check('٣ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
