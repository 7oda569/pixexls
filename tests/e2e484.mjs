// Recovery (365): the work survives the tab dying. A layer is added, the page is reloaded like a crash,
// and the design must come back — measured on the published site, from the document, not from the UI text.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const made = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  await window.__pixexls.ui.openSheet('menu'); await w(250);
  document.querySelector('[data-menu-run="layer:1"]')?.click(); await w(700);
  const layer = s.doc.layers[s.doc.layers.length - 1];
  if (layer) { layer.name = 'طبقة الاسترجاع'; layer.text = 'نص الاسترجاع'; s.commit('recovery-test', { coalesce: false }); }
  await w(1500); // give the autosave its moment
  return { before, after: s.doc.layers.length, id: layer?.id || '', name: layer?.name || '' };
});
check('١ · طبقة اتضافت قبل «العطل»', made.after > made.before, `${made.before} → ${made.after}`);

// The crash: the tab goes away without a clean save.
await p.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 3500));
const back = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const layers = s.doc.layers.map((l) => ({ id: l.id, name: l.name, text: l.text || '' }));
  return { count: layers.length, layers, found: layers.some((l) => l.name === 'طبقة الاسترجاع' || l.text === 'نص الاسترجاع') };
});
check('٢ · المستند رجع بعد الريلود', back.count >= made.after, `${back.count} طبقة`);
check('٣ · والطبقة اللي اتضافت موجودة بالاسم', back.found === true, back.layers.map((l) => l.name).slice(-3).join(' · '));
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await p.screenshot({ path: '/downloads/recovery-0149-72.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
