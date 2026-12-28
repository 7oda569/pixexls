// Phase 9j E2E: coming back to old work — the projects list opens the right document,
// a project file imports, and a high-quality export really is bigger.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile105-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

// 1) two saved documents, then open the first one from the projects list
const made = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.name = 'مشروع أ';
  store.addLayer('text', { text: 'أ' });
  await store.saveProject();
  const a = store.doc.id;
  store.newDocument({ name: 'مشروع ب', width: 800, height: 600, background: 'transparent' });
  store.addLayer('shape', { shape: 'circle', x: 100, y: 100, w: 60, h: 60 });
  await store.saveProject();
  const b = store.doc.id;
  const list = await store.listProjects();
  return { a, b, names: list.map((p) => p.name) };
});
check('المشروعين اتحفظوا في القائمة', made.names.includes('مشروع أ') && made.names.includes('مشروع ب'), JSON.stringify(made.names));
const opened = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  await store.openProject(id);
  return { name: store.doc.name, layers: store.doc.layers.length, text: (store.doc.layers.find((l) => l.type === 'text') || {}).text };
}, made.a);
check('فتح مشروع قديم بيرجّع مستنده الصح', opened.name === 'مشروع أ' && opened.text === 'أ', JSON.stringify(opened));

// 2) a project file imports back into the app
const roundTrip = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/export-engine.js', location.href).href);
  const blob = E.projectFileBlob(store.doc);
  const text = await blob.text();
  const sourceLayers = store.doc.layers.length;
  store.newDocument({ name: 'مستند فاضي', width: 400, height: 400, background: 'transparent' });
  // the real path the UI uses: store.importProjectFile(text)
  const r = await store.importProjectFile(text);
  return { ok: r.ok, layers: r.layers || 0, sourceLayers, name: r.name || null, nowOpen: store.doc.name };
});
check('ملف المشروع بيتستورد ويرجّع كل الطبقات', roundTrip.ok && roundTrip.layers === roundTrip.sourceLayers && roundTrip.nowOpen === 'مشروع أ', JSON.stringify(roundTrip));

// 3) high-quality export: 3× really produces a 3× image
const scaled = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/export-engine.js', location.href).href);
  const one = await E.exportImage(store.doc, 'png', 0.92, { scale: 1, transparent: false });
  const three = await E.exportImage(store.doc, 'png', 0.92, { scale: 3, transparent: false });
  const size = async (blob) => {
    const bmp = await createImageBitmap(blob);
    return { w: bmp.width, h: bmp.height, bytes: blob.size };
  };
  const a = await size(one.blob); const b = await size(three.blob);
  return { a, b, doc: { w: store.doc.width, h: store.doc.height } };
});
check('تصدير 1× بمقاس المستند', scaled.a.w === scaled.doc.w, `${scaled.a.w} vs ${scaled.doc.w}`);
check('تصدير 3× تلاتة أضعاف فعلًا', scaled.b.w === scaled.doc.w * 3 && scaled.b.h === scaled.doc.h * 3, `${scaled.b.w}×${scaled.b.h}`);
check('وملف الـ3× أكبر في الحجم', scaled.b.bytes > scaled.a.bytes, `${scaled.a.bytes} → ${scaled.b.bytes}`);
await page.screenshot({ path: 'tests/shots/1120-journey3.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
