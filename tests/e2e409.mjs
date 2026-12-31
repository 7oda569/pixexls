// The second promise that never fired: an export whose content is nearly the same colour as the paper
// must say "it will not show". exportContrastRisk was imported by the store and did not exist, so a bare
// catch swallowed it. This measures the probe and the toast a person actually sees.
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
  const out = { hasFn: typeof mod.exportContrastRisk === 'function' };
  if (!out.hasFn) return out;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  // white text on white paper: there, and invisible
  s.addLayer('text', { text: 'مرحبا', font: 'Cairo', size: 90, color: '#ffffff', x: 40, y: 60, w: 600, h: 160 });
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 350));
  out.whiteOnWhite = mod.exportContrastRisk(s.doc, {});
  // dark text on white paper: fine
  const layer = s.doc.layers[0];
  s.updateLayer(layer.id, { color: '#111111' }, { label: 'test', coalesce: false });
  await new Promise((r) => setTimeout(r, 350));
  out.darkOnWhite = mod.exportContrastRisk(s.doc, {});
  // transparent export keeps alpha, so nothing is hidden by the paper
  out.transparent = mod.exportContrastRisk(s.doc, { transparent: true });
  return out;
});
check('the contrast probe exists', probe.hasFn === true);
check('white on white is flagged', probe.whiteOnWhite?.risk === true, `fraction ${probe.whiteOnWhite?.fraction}`);
check('dark on white is not', probe.darkOnWhite?.risk === false, `fraction ${probe.darkOnWhite?.fraction}`);
check('a transparent export is not flagged', probe.transparent?.risk === false);

const toast = await p.evaluate(async () => {
  const ui = window.__pixexls.ui, s = window.__pixexls.store;
  const t = document.getElementById('toast');
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.addLayer('text', { text: 'مرحبا', font: 'Cairo', size: 90, color: '#ffffff', x: 40, y: 60, w: 600, h: 160 });
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 350));
  t.hidden = true;
  await ui.exportAs('png');
  await new Promise((r) => setTimeout(r, 700));
  return { text: t.hidden ? null : t.textContent, flag: !!s._lastExportLowContrast };
});
check('exporting it warns that it will not show', !!toast.text && /مش هيبان|will not show/i.test(toast.text), toast.text || 'no toast');
check('and the flag is set', toast.flag === true);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
