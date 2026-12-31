// The print export has to catch what the designer will not: preflight runs inside the export, and a
// blocking problem stops the file instead of handing over a PDF that prints badly.
//  - a font the app does not have, or a 6dpi picture, stops the print export and names the layer;
//  - a warning (200dpi) does NOT stop it — over-blocking is its own failure;
//  - once the document is clean the same button produces the file.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// Every produced file is recorded instead of downloaded, so "the export ran" is measured, not assumed.
await page.evaluate(() => {
  window.__dl = [];
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) { window.__dl.push(this.download); return; }
    return orig.apply(this, arguments);
  };
});

const fixture = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const c = document.createElement('canvas'); c.width = 40; c.height = 30;
  const cx = c.getContext('2d'); cx.fillStyle = '#1d4ed8'; cx.fillRect(0, 0, 40, 30);
  const pic = s.addImageLayer(c.toDataURL('image/png'), 40, 30, 'صورة صغيرة');
  pic.w = 700; pic.h = 525; pic.x = 20; pic.y = 20;
  const txt = s.addLayer('text', { text: 'عنوان', font: 'Helvetica Neue', size: 48, x: 40, y: 400, w: 400, h: 80 });
  s.commit('gate-fixture', { coalesce: false });
  return { pic: pic.id, txt: txt.id };
});

const openExport = await page.evaluate(async () => {
  const btn = document.querySelector('[data-sheet="export"]') || [...document.querySelectorAll('button')].find((b) => /تنزيل|download|export/i.test(b.title || '') || b.dataset.sheet === 'export');
  if (!btn) { window.__pixexls.ui.openSheet('export'); }
  else btn.click();
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); if (document.querySelector('#ex-pdf-cmyk')) break; }
  return { ok: !!document.querySelector('#ex-pdf-cmyk'), how: btn ? 'toolbar' : 'sheet' };
});
check('the export panel opens', openExport.ok, openExport.how);

const blocked = await page.evaluate(async () => {
  document.querySelector('#ex-pdf-cmyk').click();
  for (let i = 0; i < 80; i++) { await new Promise((r) => setTimeout(r, 100)); if (document.querySelector('#ex-pf-block [data-pf-gate]')) break; }
  const box = document.querySelector('#ex-pf-block [data-pf-gate]');
  return {
    gate: box ? box.dataset.pfGate : null,
    text: box ? box.textContent.replace(/\s+/g, ' ').trim() : '',
    files: window.__dl.slice(),
    label: document.querySelector('#ex-pdf-cmyk').textContent.trim()
  };
});
check('a missing font + a 6dpi picture stop the print export', blocked.gate === 'blocked', blocked.text.slice(0, 130));
check('the stop names the layer and the reason', /Helvetica Neue/.test(blocked.text) && /dpi/.test(blocked.text), blocked.text.slice(0, 200));
check('no file is produced while blocked', blocked.files.length === 0, `${blocked.files.length} files`);
check('the assumed paper is stated with its ppi', /A\d|letter/.test(blocked.text) && /\d+ ppi/.test(blocked.text), (blocked.text.match(/الورق المفترض[^·]{0,60}/) || [''])[0]);

// A warning must not block: 826px on 400px of paper is 200dpi.
const warned = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const c = document.createElement('canvas'); c.width = 826; c.height = 619;
  const cx = c.getContext('2d'); cx.fillStyle = '#0f766e'; cx.fillRect(0, 0, 826, 619);
  const pic = s.addImageLayer(c.toDataURL('image/png'), 826, 619, 'صورة 200');
  pic.w = 400; pic.h = 300; pic.x = 100; pic.y = 100;
  s.commit('warn-fixture', { coalesce: false });
  window.__dl = [];
  document.querySelector('#ex-pdf-cmyk').click();
  for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 100)); if (window.__dl.length) break; }
  const box = document.querySelector('#ex-pf-block [data-pf-gate]');
  return { gate: box ? box.dataset.pfGate : null, text: box ? box.textContent.replace(/\s+/g, ' ').trim() : '', files: window.__dl.slice() };
});
check('a 200dpi warning is said out loud but does not stop the file', warned.gate === 'warn' && warned.files.length === 1, `${warned.gate} · ${warned.files.join(',')} · ${warned.text.slice(0, 90)}`);

// And a clean document exports straight through.
const clean = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // A4-shaped canvas: nothing about this document can be worth a warning.
  s.doc.width = 794; s.doc.height = 1123;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 60, y: 60, w: 300, h: 200, fill: '#7c3aed' });
  s.commit('clean-fixture', { coalesce: false });
  window.__dl = [];
  document.querySelector('#ex-pdf-cmyk').click();
  for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 100)); if (window.__dl.length) break; }
  const box = document.querySelector('#ex-pf-block [data-pf-gate]');
  return { gate: box ? box.dataset.pfGate : null, files: window.__dl.slice() };
});
check('a clean A4-shaped document exports without a word of complaint', clean.gate === null && clean.files.length === 1, `${clean.gate} · ${clean.files.join(',')}`);

// A 4:3 design on A4 is worth one honest line, and must still export: a shape that does not match the
// paper is a decision for the designer, not a reason to refuse the file.
const mismatch = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 60, y: 60, w: 300, h: 200, fill: '#0ea5e9' });
  s.commit('mismatch-fixture', { coalesce: false });
  window.__dl = [];
  document.querySelector('#ex-pdf-cmyk').click();
  for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 100)); if (window.__dl.length) break; }
  const box = document.querySelector('#ex-pf-block [data-pf-gate]');
  return { gate: box ? box.dataset.pfGate : null, text: box ? box.textContent.replace(/\s+/g, ' ').trim() : '', files: window.__dl.slice() };
});
check('a 4:3 design on A4 is flagged once and still exports', mismatch.gate === 'warn' && mismatch.files.length === 1 && /A4/.test(mismatch.text), `${mismatch.gate} · ${mismatch.text.slice(0, 120)}`);

// The panel and the export must agree — same engine, same numbers.
const agree = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const c = document.createElement('canvas'); c.width = 40; c.height = 30;
  c.getContext('2d').fillRect(0, 0, 40, 30);
  const pic = s.addImageLayer(c.toDataURL('image/png'), 40, 30, 'صورة صغيرة');
  pic.w = 700; pic.h = 525;
  s.commit('agree-fixture', { coalesce: false });
  const m = await import(new URL('js/engines/preflight.js', location.href).href);
  const gate = await m.printGate(s.doc, { bleedPx: 0 });
  const sizeOf = m.naturalSizer();
  const sizes = new Map();
  for (const l of s.doc.layers) if (l.type === 'raster') sizes.set(l.id, await sizeOf(l));
  const panel = m.preflight(s.doc, { paper: m.paperForDoc(s.doc).paper, bleedMm: 3, targetDpi: 300, families: m.APP_FAMILIES, natural: (l) => sizes.get(l.id) || null });
  const g = gate.report.issues.find((i) => i.kind === 'image-dpi');
  const p = panel.issues.find((i) => i.kind === 'image-dpi');
  return { gateDpi: g ? g.value : null, panelDpi: p ? p.value : null, paper: gate.report.paperKey, ppi: gate.report.ppi };
});
check('the export gate and the panel measure the same dpi', agree.gateDpi != null && agree.gateDpi === agree.panelDpi, `gate ${agree.gateDpi} · panel ${agree.panelDpi} · ${agree.paper} ${agree.ppi}ppi`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
