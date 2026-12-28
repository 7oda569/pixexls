import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8q E2E: settings travel as a file — shortcuts, plugins, AI setup, no key.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile89-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the panel exists and explains honestly what "sync" means here
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(400);
const opened = await page.evaluate(() => ({
  title: document.getElementById('sheet-title').textContent.trim(),
  hasExport: !!document.getElementById('st-export'),
  text: document.getElementById('sheet-body').textContent
}));
check('لوحة نقل الإعدادات بتفتح', opened.hasExport, opened.title);
check('بتقول إن المزامنة ملف مش سيرفر', /ملف/.test(opened.text), opened.text.slice(0, 40));

// 2. export carries the real shortcuts, plugins and AI settings — never the key
const exported = await page.evaluate(async () => {
  const IO = await import(new URL('js/engines/settings-io.js', location.href).href);
  const S = await import(new URL('js/core/shortcuts.js', location.href).href);
  const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  S.saveBinding('undo', { key: 'u', meta: true, shift: false, alt: false });
  P.installPlugin({ id: 'demo-x', name: 'تجربة', version: '1', permissions: ['doc:read'], code: 'pixexls.notify("x")' });
  AI.writeSettings({ mode: 'openai', endpoint: 'https://api.example.com/v1', model: 'm1', key: 'sk-secret' });
  const data = IO.exportSettings();
  return {
    kind: data.kind,
    undo: data.bindings.undo?.key,
    plugins: data.plugins.map((p) => p.id),
    aiEndpoint: data.ai.endpoint,
    hasKey: JSON.stringify(data).includes('sk-secret')
  };
});
check('ملف الإعدادات فيه الاختصار المعدّل', exported.undo === 'u', String(exported.undo));
check('وفيه الإضافات المتثبتة', exported.plugins.includes('demo-x'), JSON.stringify(exported.plugins));
check('وفيه إعدادات المزوّد', exported.aiEndpoint === 'https://api.example.com/v1', exported.aiEndpoint);
check('والمفتاح مش موجود في الملف', exported.hasKey === false, '');

// 3. importing on a "fresh device" restores everything
const imported = await page.evaluate(async () => {
  const IO = await import(new URL('js/engines/settings-io.js', location.href).href);
  const data = IO.exportSettings();
  localStorage.removeItem('pixexls.bindings.v1');
  localStorage.removeItem('pixexls.plugins.v1');
  localStorage.setItem('pixexls.ai.v1', JSON.stringify({ key: 'device-key' }));
  const r = IO.importSettings(JSON.stringify(data));
  const S = await import(new URL('js/core/shortcuts.js', location.href).href);
  const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  return {
    ok: r.ok, summary: r.summary,
    undo: S.loadBindings().undo.key,
    plugins: P.listPlugins().map((p) => p.id),
    aiKey: AI.readSettings().key
  };
});
check('الاستيراد بيرجّع الاختصارات', imported.ok && imported.undo === 'u', String(imported.undo));
check('والاستيراد بيرجّع الإضافات', imported.plugins.includes('demo-x'), JSON.stringify(imported.plugins));
check('مفتاح الجهاز التاني مايتغيّرش بالاستيراد', imported.aiKey === 'device-key', String(imported.aiKey));

// 4. a junk file is refused instead of half-applying
const junk = await page.evaluate(async () => {
  const IO = await import(new URL('js/engines/settings-io.js', location.href).href);
  const a = IO.importSettings('not json');
  const b = IO.importSettings(JSON.stringify({ hello: 'world' }));
  return { a: a.reason, b: b.reason };
});
check('ملف مش JSON بيترفض', junk.a === 'notJson', junk.a);
check('وملف مش بتاع البرنامج بيترفض', junk.b === 'notSettings', junk.b);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/950-settings.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
