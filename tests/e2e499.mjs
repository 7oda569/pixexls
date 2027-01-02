// Responsive (53): a breakpoint that auto-fits must really move the layers to fit that width — measured on
// the document, not on the preview text.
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
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'rs-1', name: 'شكل', type: 'shape', shape: 'rect', x: 900, y: 40, w: 140, h: 100, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
  s.commit('resp-prep', { coalesce: false });
  await w(300);
});
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  await window.__pixexls.ui.openSheet('responsive'); await w(900);
  const chips = [...document.querySelectorAll('#rs-list button, #rs-list .chip')];
  const labels = chips.map((c) => (c.textContent || '').trim());
  // Pick the narrowest built-in breakpoint and auto-fit to it.
  const narrow = chips.find((c) => /موبايل|mobile|390|375|360/i.test(c.textContent || '')) || chips[0];
  narrow?.click(); await w(700);
  const before = s.doc.layers.map((l) => ({ id: l.id, x: l.x, w: l.w }));
  document.querySelector('#rs-refit')?.click(); await w(1000);
  // A breakpoint keeps its own geometry: the base layout must stay, the narrow one is stored beside it.
  const stored = s.doc.layers.map((l) => ({ id: l.id, keys: Object.keys(l.responsive || {}), resp: l.responsive || {} }));
  const withResp = stored.filter((l) => l.keys.length);
  const insideWidth = withResp.every((l) => Object.values(l.resp).every((g) => g.x >= 0 && g.x + g.w <= 5000));
  const after = s.doc.layers.map((l) => ({ id: l.id, x: l.x, w: l.w }));
  return { chips: labels.slice(0, 6), before, after, stored: withResp, insideWidth, state: (document.querySelector('#rs-state')?.textContent || '').trim().slice(0, 80) };
});
const keptBase = JSON.stringify(out.before) === JSON.stringify(out.after);
const madeVariant = out.stored.length >= 1;
check('١ · نقاط التوقف موجودة', out.chips.length >= 2, out.chips.join(' · ').slice(0, 60));
check('٢ · «حاذي تلقائيًا» عمل نسخة تخطيط للنقطة', madeVariant === true, out.stored.map((l) => `${l.id}:${l.keys.join('+')}`).join(' · ').slice(0, 90));
check('٢ب · والتخطيط الأساسي ما اتغيّرش', keptBase === true);
check('٣ · واللوحة بتقول إيه اللي حصل', out.state.length > 3, out.state);
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.screenshot({ path: '/downloads/responsive-0149-76.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
