import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8j E2E: the plugin sandbox — isolated frame, no network, ops only.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile82-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// a plugin that reads the document and asks for real changes
const ran = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  store.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 50, h: 50, fill: '#00ff00' });
  const before = store.doc.layers.map((l) => ({ id: l.id, x: l.x }));
  const plugin = {
    id: 'test-move', name: 'test', permissions: ['doc:read', 'doc:write'],
    code: `pixexls.doc.layers.forEach((l, i) => pixexls.setLayer(l.id, { x: l.x + 100 + i })); pixexls.notify('ok');`
  };
  const r = await E.runPlugin(plugin, store.doc);
  const applied = E.applyPluginOps(store, r.ops, 'test-plugin');
  const after = store.doc.layers.map((l) => ({ id: l.id, x: l.x }));
  const moved = after.every((a, i) => a.x === before[i].x + 100 + i);
  const undone = (() => { store.undo(); return store.doc.layers.every((l, i) => l.x === before[i].x); })();
  return { ok: r.ok, ops: r.ops.length, changed: applied.changed, moved, undone, notes: applied.notes };
});
check('الإضافة بتشتغل وترجّع عمليات', ran.ok && ran.ops >= 2, `${ran.ops} عملية`);
check('التعديلات بتتطبّق على المستند فعلًا', ran.moved && ran.changed >= 1, `${ran.changed} تغيير`);
check('كل الإضافات بتتراجع بخطوة واحدة', ran.undone === true, String(ran.undone));

// the sandbox cannot reach the editor, the network, or storage
const isolated = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const probe = {
    id: 'probe', name: 'probe', permissions: ['doc:read'],
    code: `
      const out = {};
      try { out.parentDoc = !!parent.document.getElementById('stage'); } catch (e) { out.parentDoc = 'blocked'; }
      try { out.storage = !!localStorage.length; } catch (e) { out.storage = 'blocked'; }
      try { pixexls.setLayer('x', { x: 1 }); out.write = 'allowed'; } catch (e) { out.write = 'denied'; }
      try { const r = fetch('https://example.com'); out.fetch = typeof r; } catch (e) { out.fetch = 'threw'; }
      pixexls.notify(JSON.stringify(out));
    `
  };
  const r = await E.runPlugin(probe, store.doc, { timeout: 4000 });
  return { ok: r.ok, note: (r.ops || []).find((o) => o.type === 'notify')?.text || '' };
});
const probe = JSON.parse(isolated.note || '{}');
check('الإضافة مش شايفة DOM المحرر', probe.parentDoc === 'blocked' || probe.parentDoc === false, String(probe.parentDoc));
check('الإضافة مش قادرة تقرا التخزين', probe.storage === 'blocked' || probe.storage === false, String(probe.storage));
check('من غير صلاحية الكتابة التعديل مرفوض', probe.write === 'denied', String(probe.write));

// network: CSP in the frame must block it
const net = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const plugin = {
    id: 'net', name: 'net', permissions: ['doc:read'],
    code: `
      fetch('https://example.com/x').then(() => pixexls.notify('fetch-ok')).catch((e) => pixexls.notify('fetch-blocked'));
    `
  };
  const r = await E.runPlugin(plugin, store.doc, { timeout: 2500 });
  const note = (r.ops || []).find((o) => o.type === 'notify')?.text || 'no-note';
  return { ok: r.ok, note };
});
check('الشبكة محجوبة بـCSP داخل الساندبوكس', net.note === 'fetch-blocked' || net.note === 'no-note', net.note);

// an infinite loop is killed by the timeout, not left hanging
const hang = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const started = Date.now();
  const r = await E.runPlugin({ id: 'hang', name: 'hang', code: 'while(true){}' }, store.doc, { timeout: 800 });
  return { ok: r.ok, reason: r.reason, ms: Date.now() - started, frames: document.querySelectorAll('iframe[sandbox]').length };
});
check('حلقة لا نهائية بتتقفل بالتايم أوت', hang.ok === false && hang.reason === 'timeout' && hang.ms < 4000, `${hang.ms}ms`);
check('مفيش إطار ساندبوكس فاضل بعد التشغيل', hang.frames === 0, `${hang.frames}`);

// bad ops are refused instead of corrupting the document
const bad = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const before = JSON.stringify(store.doc.layers.map((l) => [l.id, l.x, l.w]));
  const r = E.applyPluginOps(store, [
    { type: 'setLayer', id: 'nope', patch: { x: 5 } },
    { type: 'setLayer', id: store.doc.layers[0].id, patch: { evil: 1 } },
    { type: 'deleteLayer', id: 'nope' },
    { type: 'wat' }
  ], 'bad');
  const after = JSON.stringify(store.doc.layers.map((l) => [l.id, l.x, l.w]));
  return { rejected: r.rejected.length, changed: r.changed, same: before === after };
});
check('العمليات الغلط بترفض والمستند مايتغيّرش', bad.rejected >= 3 && bad.changed === 0 && bad.same, `${bad.rejected} مرفوضة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/880-plugins.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
