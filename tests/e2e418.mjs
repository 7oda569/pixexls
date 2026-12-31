// req. 114 — the cache gives memory back. Ten 1080 layers hold ~40MB of canvas and nothing used to
// release it; now the least recently drawn layers drop their canvas when the document goes over budget.
// The test proves two things at once: memory comes down, and the picture is unchanged.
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
  const budget = ren.getCacheBudget();
  s.doc.width = 1080; s.doc.height = 1080;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('f', { coalesce: false });
  const c = document.createElement('canvas'); c.width = 900; c.height = 900;
  const x = c.getContext('2d');
  for (let i = 0; i < 40; i += 1) { x.fillStyle = `hsl(${i * 9},70%,50%)`; x.fillRect((i % 8) * 110, Math.floor(i / 8) * 180, 100, 160); }
  const src = c.toDataURL('image/png');
  for (let i = 0; i < 10; i += 1) s.addImageLayer(src, 900, 900, `L${i}`);
  s.commit('f', { coalesce: false });
  await sleep(600);

  // A small budget so the trim has to happen in this test rather than on someone's phone.
  ren.setCacheBudget(3 * 1000 * 1000);
  const canvas = document.createElement('canvas'); canvas.width = 540; canvas.height = 540;
  const ctx = canvas.getContext('2d');
  ren.renderDocument(s.doc, ctx, { scale: 0.5 });
  const before = canvas.toDataURL();
  const stats = ren.cacheStats(s.doc.layers);
  // Draw again: the dropped caches rebuild, and the picture has to come out identical.
  ren.renderDocument(s.doc, ctx, { scale: 0.5 });
  const after = canvas.toDataURL();
  ren.setCacheBudget(budget);
  return { budget, stats, sameAfterTrim: before === after, layers: s.doc.layers.length };
});

check('the document has ten layers', out.layers === 10);
check('the cache was trimmed to the budget', out.stats.px <= out.stats.budget, `${Math.round(out.stats.px / 1000)}k px of ${Math.round(out.stats.budget / 1000)}k`);
check('some layers gave their canvas back', out.stats.cached < 10, `${out.stats.cached} of 10 still cached`);
check('the picture is identical after the trim', out.sameAfterTrim === true);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
