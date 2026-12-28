// PUBLIC API E2E: everything docs/PUBLIC-API.md promises on window.__pixexls exists and works —
// the store commands, the bus, the sheet entry point, and the plugin sandbox with its permissions.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile139-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const surface = await page.evaluate(() => {
  const p = window.__pixexls;
  return {
    keys: Object.keys(p),
    hasStore: !!p.store, hasBus: !!p.bus, hasUi: !!p.ui, hasView: !!p.view
  };
});
check('نقطة الدخول فيها store وbus وui وview', surface.hasStore && surface.hasBus && surface.hasUi && surface.hasView, surface.keys.join(','));

const methods = await page.evaluate(() => {
  const names = ['addLayer','addImageLayer','updateLayer','deleteLayer','setActiveLayer','alignSelected','distributeSelected','mergeDown','flattenLayers','undo','redo','commit','newDocument','setDocument','resizeCanvas','rotateCanvas','setFilters','resetFilters','setAdjust','resetAdjust','addMask','removeMask','resetMask','invertMask','detectSmartLayers','applySmartLayers','stageSuggestion','applyStagedEdits','clearStagedEdits','stagedEditRows','setReference','saveProjectFile'];
  const s = window.__pixexls.store;
  return { missing: names.filter((n) => typeof s[n] !== 'function'), total: names.length };
});
check('كل أوامر store الموثّقة موجودة', methods.missing.length === 0, methods.missing.join(',') || `${methods.total} أمر`);

const busWorks = await page.evaluate(async () => {
  const bus = window.__pixexls.bus;
  let hit = 0;
  const fn = () => { hit += 1; };
  bus.on('doc:changed', fn);
  window.__pixexls.store.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 50, h: 50, fill: '#123456' });
  await new Promise((r) => setTimeout(r, 200));
  return { hit };
});
check('الـbus بيبعت doc:changed على التعديل', busWorks.hit > 0, `${busWorks.hit} حدث`);

const sheet = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('analysis');
  await new Promise((r) => setTimeout(r, 600));
  return { open: !!document.querySelector('#an-run') };
});
check('ui.openSheet بيفتح لوحة حقيقية', sheet.open === true, '');

const plugin = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  const doc = window.__pixexls.store.doc;
  const ok = await m.runPlugin({ id: 'e2e-ok', permissions: ['doc:write'], code: `pixexls.log('طبقات', pixexls.doc.layers.length); pixexls.setLayer(pixexls.doc.layers[0].id, { opacity: 0.5 }); pixexls.notify('تم');` }, doc, { timeout: 4000 });
  const denied = await m.runPlugin({ id: 'e2e-denied', permissions: [], code: `pixexls.setLayer(pixexls.doc.layers[0].id, { opacity: 0.1 });` }, doc, { timeout: 4000 });
  const hostile = await m.runPlugin({ id: 'e2e-hostile', permissions: ['doc:write'], code: `pixexls.setLayer(pixexls.doc.layers[0].id, { evilField: 1, opacity: 0.9 });` }, doc, { timeout: 4000 });
  return {
    okOps: ok.ops ? ok.ops.length : -1,
    okLog: ok.log || [],
    deniedError: (denied.error || '') + (denied.message || ''),
    hostilePatch: hostile.ops && hostile.ops[0] ? hostile.ops[0].patch : null
  };
});
check('الإضافة بصلاحية doc:write بتشتغل وتبعت عمليات', plugin.okOps >= 2, `${plugin.okOps} عملية`);
check('وبتقرا المستند للقراءة فقط', Array.isArray(plugin.okLog) && plugin.okLog.length >= 1, (plugin.okLog[0] || '').slice(0, 30));
check('من غير doc:write بترمي permission denied', /permission denied/.test(plugin.deniedError), plugin.deniedError.slice(0, 50));
const stripped = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  const s = window.__pixexls.store;
  const id = s.doc.layers[0].id;
  const res = m.applyPluginOps(s, [{ type: 'setLayer', id, patch: { evilField: 1, opacity: 0.7 } }], 'hostile');
  const layer = s.doc.layers.find((l) => l.id === id);
  return { changed: res.changed, hasEvil: Object.prototype.hasOwnProperty.call(layer, 'evilField'), opacity: layer.opacity };
});
check('والحقول الغريبة بتترمى وقت التطبيق', stripped.changed === 1 && stripped.hasEvil === false && stripped.opacity === 0.7, JSON.stringify(stripped));

const applied = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  const s = window.__pixexls.store;
  const before = s.doc.layers[0].opacity;
  const h0 = s.history.stack.length;
  m.applyPluginOps(s, [{ type: 'setLayer', id: s.doc.layers[0].id, patch: { opacity: 0.4 } }], 'plugin-test');
  return { before, after: s.doc.layers[0].opacity, steps: s.history.stack.length - h0 };
});
check('عمليات الإضافة بتتطبق كخطوة واحدة', applied.after === 0.4 && applied.steps === 1, `${applied.before} → ${applied.after} · ${applied.steps} خطوة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e139.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
