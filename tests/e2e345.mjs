// White text on a transparent canvas exported onto a white page is a valid file with nothing visible
// in it. The app must warn about that export (and about nothing else), and still write the file.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));

const makeText = async (color, bg) => page.evaluate(async (color, bg) => {
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.doc.width = 600; s.doc.height = 400;
  s.doc.background = bg || 'transparent';
  if (bg === 'color') s.doc.backgroundColor = '#101827';
  const id = s.addLayer('text');
  const l = s.doc.layers.find((x) => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 120; l.w = 520; l.h = 140; l.fontSize = 96; l.color = color;
  l.rev = (l.rev || 0) + 1;
  s.commit('text');
  return s.doc.layers.length;
}, color, bg);

const run = async (opts) => page.evaluate(async (opts) => {
  const s = window.__pixexls.store;
  const name = await s.exportTo('png', 0.9, opts);
  return { lowContrast: s._lastExportLowContrast === true, blank: s._lastExportBlank === true, name: String(name || '') };
}, opts);

// 1. white text, transparent canvas, opaque export → warn
await makeText('#ffffff', 'transparent');
const white = await run({ scale: 1, transparent: false });
check('white text on a transparent canvas warns when flattened onto white', white.lowContrast === true, JSON.stringify(white));
check('the file is still written (a warning, not a block)', !!white.name && !white.blank, white.name);

// 2. the toast says it in words
const toast = await page.evaluate(async () => {
  await window.__pixexls.ui.exportAs('png', 0.9, { scale: 1, transparent: false });
  await new Promise((r) => setTimeout(r, 300));
  const el = document.getElementById('toast');
  return el ? el.textContent.trim() : '';
});
check('the toast says the export will not show', /مش هيبان|will not show/i.test(toast), toast);

// 3. black text, same canvas, same export → no warning
await makeText('#111111', 'transparent');
const black = await run({ scale: 1, transparent: false });
check('black text on a transparent canvas does not warn', black.lowContrast === false, JSON.stringify(black));

// 4. white text exported WITH transparency → no warning (the alpha is kept)
await makeText('#ffffff', 'transparent');
const keepAlpha = await run({ scale: 1, transparent: true });
check('white text exported with transparency does not warn', keepAlpha.lowContrast === false, JSON.stringify(keepAlpha));

// 5. white text on a dark document background → no warning
await makeText('#ffffff', 'color');
const dark = await run({ scale: 1, transparent: false });
check('white text on a dark background does not warn', dark.lowContrast === false, JSON.stringify(dark));

// 6. the dark-background case is not a false pass because the probe broke: the risk probe is live
const probe = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const s = window.__pixexls.store;
  const a = m.exportContrastRisk({ ...s.doc, background: 'transparent' }, { transparent: false });
  const b = m.exportContrastRisk({ ...s.doc, background: 'transparent', layers: s.doc.layers.map((l) => ({ ...l, color: '#000000', rev: (l.rev || 0) + 1 })) }, { transparent: false });
  return { white: a, black: b };
});
check('the probe measures both cases (white risky, black safe)', probe.white.risk === true && probe.black.risk === false, JSON.stringify(probe));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
