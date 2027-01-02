// Performance (356) with the bounds written down: each everyday action has a number it must stay under,
// and the test prints what it measured so a slower machine can be argued with instead of guessed about.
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
  const time = async (fn) => { const t = performance.now(); await fn(); return Math.round(performance.now() - t); };
  s.doc.layers.push({ id: 'perf-1', name: 'مستطيل', type: 'shape', shape: 'rect', x: 20, y: 20, w: 400, h: 300, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
  s.commit('perf-prep', { coalesce: false });
  await w(300);
  const openPanel = await time(async () => { await window.__pixexls.ui.openSheet('adjust'); await w(150); document.querySelector('#sheet-close')?.click(); });
  const undo = await time(() => { s.doc.layers[0].x += 10; s.commit('perf', { coalesce: false }); s.undo(); });
  const filter = await time(async () => { s.doc.layers[s.doc.layers.length - 1].adjust = { brightness: 1.2, contrast: 1.1 }; s.commit('perf-filter', { coalesce: false }); await w(120); });
  const exportPng = await time(async () => {
    const { exportImage } = await import(new URL('js/engines/export-engine.js', location.href).href);
    await exportImage(s.doc, 'png', 0.92, { scale: 1, transparent: false });
  });
  const zoom = await time(async () => { for (let i = 0; i < 20; i += 1) { s.view.zoom = 1 + i * 0.05; window.dispatchEvent(new Event('resize')); await new Promise((r) => requestAnimationFrame(() => r())); } });
  return { openPanel, undo, filter, exportPng, zoom };
});
console.log(JSON.stringify(out));
check('١ · فتح لوحة تحت ٣٠٠ مللي', out.openPanel < 300, `${out.openPanel}ms`);
check('٢ · تراجع تحت ١٠٠ مللي', out.undo < 100, `${out.undo}ms`);
check('٣ · تعديل فلتر على مستند ١٠٨٠ تحت ٣٠٠ مللي', out.filter < 300, `${out.filter}ms`);
check('٤ · تصدير PNG تحت ٢٠٠٠ مللي', out.exportPng < 2000, `${out.exportPng}ms`);
check('٥ · ٢٠ خطوة زوم تحت ٧٠٠ مللي', out.zoom < 700, `${out.zoom}ms (${Math.round(out.zoom / 20)}ms للخطوة)`);
check('٦ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
