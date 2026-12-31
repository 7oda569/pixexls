// The warning the app promised: an export of an empty design must say the design is empty instead of
// reporting a plain success. The probe (documentIsBlank) did not exist, so the warning never fired.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1280, height: 860 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const probe = await p.evaluate(async () => {
  const mod = await import(new URL('js/engines/export-engine.js', location.href).href);
  const s = window.__pixexls.store;
  const out = { hasFn: typeof mod.documentIsBlank === 'function' };
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('f', { coalesce: false });
  out.emptyDoc = mod.documentIsBlank ? mod.documentIsBlank(s.doc) : null;
  s.addLayer('shape', { shape: 'rect', x: 40, y: 40, w: 200, h: 120, color: '#7c3aed' });
  s.commit('f', { coalesce: false });
  out.withShape = mod.documentIsBlank ? mod.documentIsBlank(s.doc) : null;
  return out;
});
check('the blank probe exists', probe.hasFn === true);
check('an empty document reads as blank', probe.emptyDoc === true, String(probe.emptyDoc));
check('a document with a shape does not', probe.withShape === false, String(probe.withShape));

const toastOf = async () => p.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const s = window.__pixexls.store;
  const t = document.getElementById('toast');
  t.hidden = true;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 250));
  await ui.exportAs('png');
  await new Promise((r) => setTimeout(r, 700));
  return { text: t.hidden ? null : t.textContent, blank: !!s._lastExportBlank };
});
const empty = await toastOf();
check('exporting an empty design says it is empty', !!empty.text && /فاضي|empty/i.test(empty.text), empty.text || 'no toast');
check('and the blank flag is set', empty.blank === true);

const real = await p.evaluate(async () => {
  const ui = window.__pixexls.ui, s = window.__pixexls.store;
  const t = document.getElementById('toast');
  s.addLayer('shape', { shape: 'rect', x: 40, y: 40, w: 200, h: 120, color: '#7c3aed' });
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 250));
  t.hidden = true;
  await ui.exportAs('png');
  await new Promise((r) => setTimeout(r, 700));
  return { text: t.hidden ? null : t.textContent, blank: !!s._lastExportBlank };
});
check('a real design still reports a normal export', !!real.text && !/فاضي|empty/i.test(real.text), real.text || 'no toast');
check('and is not flagged blank', real.blank === false);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
