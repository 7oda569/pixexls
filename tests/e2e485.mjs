// Long session (238): 300 edits in a row — add, undo, redo, delete — then what the browser holds in memory
// and whether the editor still answers. Growth is stated in megabytes, with both ends written down.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--js-flags=--expose-gc'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const cdp = await p.target().createCDPSession();
await cdp.send('Performance.enable').catch(() => {});
const heap = async () => {
  const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] }));
  const hit = (m.metrics || []).find((x) => x.name === 'JSHeapUsedSize');
  return hit ? Math.round(hit.value / (1024 * 1024) * 10) / 10 : null;
};
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });
await new Promise((r) => setTimeout(r, 1200));
const before = await heap();

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  const t0 = performance.now();
  for (let i = 0; i < 300; i += 1) {
    s.doc.layers.push({ id: `sess-${i}`, name: `طبقة ${i}`, type: 'shape', shape: 'rect', x: i % 400, y: i % 300, w: 40, h: 30, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
    s.commit('session-add', { coalesce: false });
    if (i % 3 === 0) { s.undo(); }
    if (i % 5 === 0) { s.redo(); }
    if (i % 7 === 0 && s.doc.activeLayerId) { s.deleteLayer(s.doc.activeLayerId); }
    if (i % 50 === 0) await w(10);
  }
  const ms = Math.round(performance.now() - t0);
  await w(800);
  // Still answering: one more edit must land.
  const n = s.doc.layers.length;
  s.doc.layers.push({ id: 'after-300', name: 'بعد ٣٠٠', type: 'shape', shape: 'rect', x: 10, y: 10, w: 20, h: 20, fill: '#0f0', visible: true, opacity: 1, blend: 'normal' });
  s.commit('after', { coalesce: false });
  return { ms, layers: n, responded: s.doc.layers.length === n + 1 };
});
await new Promise((r) => setTimeout(r, 1500));
const after = await heap();
const growth = before !== null && after !== null ? Math.round((after - before) * 10) / 10 : null;
console.log(JSON.stringify({ before, after, growth, ops: 300, ms: out.ms }));
check('١ · ٣٠٠ عملية خلصوا', out.responded === true, `${out.ms}ms · ${out.layers} طبقة`);
check('٢ · والبرنامج لسه بيرد بعدهم', out.responded === true);
check('٣ · الزيادة في الذاكرة أقل من ٣٠ ميجا', growth !== null && growth < 30, `قبل ${before}MB · بعد ${after}MB · زيادة ${growth}MB`);
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
