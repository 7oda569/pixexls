// Plugin gallery E2E: six ready plugins ship with the app, each installs in one click, and the ones
// that edit the document really do what their description says — checked on the document itself.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile153-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

const gallery = await page.evaluate(async () => {
  const pe = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  return {
    count: pe.PLUGIN_GALLERY.length,
    ids: pe.PLUGIN_GALLERY.map((g) => g.id),
    allHaveCode: pe.PLUGIN_GALLERY.every((g) => typeof g.code === 'string' && g.code.length > 40),
    allHavePerms: pe.PLUGIN_GALLERY.every((g) => Array.isArray(g.permissions) && g.permissions.length > 0),
    readOnly: pe.PLUGIN_GALLERY.filter((g) => !g.permissions.includes('doc:write')).map((g) => g.id)
  };
});
check('السوق المحلي فيه ٦ إضافات بكود حقيقي وصلاحيات', gallery.count === 6 && gallery.allHaveCode && gallery.allHavePerms, gallery.ids.join(','));
check('وفيه إضافة قراءة فقط (بدون صلاحية كتابة)', gallery.readOnly.length === 1 && gallery.readOnly[0] === 'report-count', gallery.readOnly.join(','));

// Run the grid-snap plugin for real through the worker and apply its operations.
const runOne = (id, setup) => page.evaluate(async ({ id, setup }) => {
  const s = window.__pixexls.store;
  const pe = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  for (const box of setup) s.addLayer('shape', { shape: 'rect', x: box[0], y: box[1], w: box[2], h: box[3], fill: box[4], radius: 0 });
  const plugin = pe.PLUGIN_GALLERY.find((g) => g.id === id);
  const run = await pe.runPlugin(plugin, s.doc);
  const applied = run.ok ? pe.applyPluginOps(s, run.ops, plugin.id) : { changed: 0, notes: [] };
  return {
    ok: run.ok, reason: run.reason, changed: applied.changed, notes: applied.notes,
    layers: s.doc.layers.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h, fill: l.fill, visible: l.visible }))
  };
}, { id, setup });

const snap = await runOne('grid-snap-20', [[13, 27, 100, 50, '#d92b2b'], [77, 93, 60, 60, '#2b6fd9'], [141, 158, 40, 40, '#2b9d4b']]);
check('«محاذاة على شبكة ٢٠» بيشتغل فعلًا', snap.ok === true && snap.layers.every((l) => l.x % 20 === 0 && l.y % 20 === 0), JSON.stringify(snap.layers.map((l) => [l.x, l.y])));
check('وبيقول عدد الطبقات اللي اتظبطت', /اتحاذت 3/.test((snap.notes || []).join(' ')), (snap.notes || []).join(' '));

const even = await runOne('even-spacing-v', [[0, 0, 100, 100, '#111111'], [0, 200, 100, 50, '#222222'], [0, 500, 100, 150, '#333333']]);
const gaps = even.layers.slice().sort((a, b) => a.y - b.y).slice(0, -1).map((l, i, arr) => (i < arr.length) ? 0 : 0);
const sorted = even.layers.slice().sort((a, b) => a.y - b.y);
const gap1 = sorted[1].y - (sorted[0].y + sorted[0].h);
const gap2 = sorted[2].y - (sorted[1].y + sorted[1].h);
check('«مسافات متساوية» بتخلي الفراغين زي بعض', Math.abs(gap1 - gap2) <= 1, `${gap1} و ${gap2}`);

const unify = await runOne('unify-fill', [[0, 0, 50, 50, '#d92b2b'], [60, 0, 50, 50, '#2b6fd9'], [120, 0, 50, 50, '#2b9d4b']]);
check('«لون واحد» بيوحّد لون كل الأشكال على الأول', unify.layers.every((l) => l.fill === '#d92b2b'), unify.layers.map((l) => l.fill).join(','));

const margins = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const pe = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  s.doc.layers = [];
  s.addLayer('shape', { shape: 'rect', x: -50, y: -30, w: 100, h: 100, fill: '#d92b2b', radius: 0 });
  s.addLayer('shape', { shape: 'rect', x: s.doc.width - 20, y: s.doc.height - 20, w: 100, h: 100, fill: '#2b6fd9', radius: 0 });
  const plugin = pe.PLUGIN_GALLERY.find((g) => g.id === 'margins-40');
  const run = await pe.runPlugin(plugin, s.doc);
  pe.applyPluginOps(s, run.ops, plugin.id);
  return { pos: s.doc.layers.map((l) => [l.x, l.y]), W: s.doc.width, H: s.doc.height };
});
check('«هوامش ٤٠» بتزقّ الطبقات اللي برّه لجوه', margins.pos[0][0] === 40 && margins.pos[0][1] === 40 && margins.pos[1][0] === margins.W - 140, JSON.stringify(margins.pos));

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('plugins');
  await new Promise((r) => setTimeout(r, 800));
  const buttons = [...document.querySelectorAll('[data-gallery]')].map((b) => b.dataset.gallery);
  const btn = document.querySelector('[data-gallery="grid-snap-20"]');
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 600));
  const pe = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  return { buttons, installed: pe.listPlugins().map((p) => p.id) };
});
check('اللوحة بتعرض الستة وزرار التثبيت بيشتغل', ui.buttons.length === 6 && ui.installed.includes('grid-snap-20'), `${ui.buttons.length} زرار · متثبت: ${ui.installed.join(',')}`);

const guard = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const pe = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  // The read-only plugin must not be able to change the document even if its code tried to.
  const sneaky = { id: 'sneaky', name: 'sneaky', version: '1', permissions: ['doc:read'], code: 'pixexls.setLayer(pixexls.doc.layers[0].id, { x: 999 });' };
  const run = await pe.runPlugin(sneaky, s.doc);
  return { ok: run.ok, reason: run.reason, message: run.message || '', ops: (run.ops || []).length };
});
check('إضافة بصلاحية قراءة بس مابتقدرش تكتب', guard.ok === false && guard.ops === 0, `${guard.reason} ${guard.message}`.trim().slice(0, 60));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
