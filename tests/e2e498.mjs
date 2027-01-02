// Design tokens (54): the buttons must move real layers, not print numbers. Measured from the document:
// positions snapped to the spacing unit, text sizes snapped to the type scale.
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

const before = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'tk-1', name: 'شكل أ', type: 'shape', shape: 'rect', x: 37, y: 51, w: 120, h: 90, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
  s.doc.layers.push({ id: 'tk-2', name: 'شكل ب', type: 'shape', shape: 'rect', x: 143, y: 27, w: 100, h: 80, fill: '#1b2a4a', visible: true, opacity: 1, blend: 'normal' });
  s.doc.layers.push({ id: 'tk-3', name: 'نص', type: 'text', text: 'عنوان', x: 60, y: 300, w: 400, h: 80, size: 33, color: '#f4f6fa', visible: true, opacity: 1, blend: 'normal' });
  s.commit('tokens-prep', { coalesce: false });
  await w(300);
  await window.__pixexls.ui.openSheet('tokens'); await w(900);
  return s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y, size: l.size }));
});

const afterSpace = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#tk-apply-space')?.click(); await w(900);
  const s = window.__pixexls.store;
  return s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y }));
});
const shapes = afterSpace.filter((l) => l.id === 'tk-1' || l.id === 'tk-2');
const snapped = shapes.every((l) => l.x % 8 === 0 && l.y % 8 === 0);
check('١ · «طبّق» المسافات حرّك الطبقات لمضاعفات ٨', snapped === true, shapes.map((l) => `${l.id}: ${l.x},${l.y}`).join(' · '));

const afterType = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#tk-apply-type')?.click(); await w(900);
  const s = window.__pixexls.store;
  const t = s.doc.layers.find((l) => l.id === 'tk-3');
  return { size: t?.size, before: 33 };
});
check('٢ · «مقاسات النص» غيّرت حجم النص فعلًا', afterType.size !== afterType.before, `${afterType.before} → ${afterType.size}`);

const undo = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  s.undo(); await w(400);
  const t = s.doc.layers.find((l) => l.id === 'tk-3');
  return t?.size;
});
check('٣ · وتراجع واحد بيرجّع الحجم القديم', undo === 33, `رجع ${undo}`);
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.screenshot({ path: '/downloads/tokens-0149-75.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
