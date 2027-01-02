// Rendering determinism (232): the same document drawn twice must give the same pixels. If it does not,
// every export and every "before/after" comparison is a guess. Measured from the canvas bytes.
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
  const s = window.__pixexls.store;
  // A design with a bit of everything: shape, text, gradient, opacity.
  s.doc.layers.push({ id: 'det-1', name: 'مستطيل', type: 'shape', shape: 'rect', x: 40, y: 40, w: 300, h: 200, fill: '#c81d25', visible: true, opacity: 0.85, blend: 'normal' });
  s.doc.layers.push({ id: 'det-2', name: 'نص', type: 'text', text: 'بيكسلز', x: 80, y: 300, w: 400, h: 80, size: 48, color: '#f4f6fa', visible: true, opacity: 1, blend: 'normal' });
  s.commit('determinism', { coalesce: false });

  const shot = () => {
    const c = document.createElement('canvas');
    c.width = s.doc.width; c.height = s.doc.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    renderDocument(s.doc, ctx, { scale: 1, withBackground: true });
    return ctx.getImageData(0, 0, c.width, c.height).data;
  };
  const a = shot();
  const b2 = shot();
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b2[i] || a[i + 1] !== b2[i + 1] || a[i + 2] !== b2[i + 2] || a[i + 3] !== b2[i + 3]) diff += 1;
  const painted = (() => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 0) n += 1; return n; })();
  return { diff, total: a.length / 4, painted };
});
check('١ · الرسمة فيها محتوى فعلًا', out.painted > 1000, `${out.painted} بكسل`);
check('٢ · رسمتين لنفس المستند = نفس البكسلات', out.diff === 0, `${out.diff} بكسل مختلف من ${out.total}`);
check('٣ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await p.screenshot({ path: '/downloads/determinism-0149-72.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
