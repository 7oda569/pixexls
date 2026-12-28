// Pages E2E: several designs in one project — each page keeps its own layers, switching saves the
// one you were on, the last page cannot be deleted, and pages survive save + reload.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile144-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const start = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('shape', { shape: 'rect', x: 40, y: 40, w: 200, h: 200, fill: '#d92b2b' });
  s.commit('p1');
  return { count: s.pageCount(), active: s.doc.activePage, layers: s.doc.layers.length };
});
check('البداية صفحة واحدة', start.count === 1 && start.active === 0, JSON.stringify(start));

const added = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.addPage({});
  const out = { count: s.pageCount(), active: s.doc.activePage, layers: s.doc.layers.length };
  s.addLayer('text', { text: 'صفحة تانية', x: 40, y: 40, w: 400, h: 100, size: 40 });
  s.commit('p2');
  return { ...out, layersAfter: s.doc.layers.length };
});
check('صفحة جديدة بتتضاف وتتفتح فاضية', added.count === 2 && added.active === 1 && added.layers === 0, JSON.stringify(added));
check('والشغل عليها بيتسجل فيها', added.layersAfter === 1, String(added.layersAfter));

const switched = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.switchPage(0);
  const p1 = s.doc.layers.map((l) => l.type);
  s.switchPage(1);
  const p2 = s.doc.layers.map((l) => l.type);
  return { p1, p2, pages: s.pageCount() };
});
check('الرجوع لصفحة ١ بيرجّع طبقاتها', switched.p1.join(',') === 'shape', switched.p1.join(','));
check('والرجوع لصفحة ٢ بيرجّع طبقاتها', switched.p2.join(',') === 'text', switched.p2.join(','));
check('وعدد الصفحات ثابت', switched.pages === 2, String(switched.pages));

const guard = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const first = s.deletePage(0);
  const after = { pages: s.pageCount(), layers: s.doc.layers.map((l) => l.type) };
  const last = s.deletePage(0);
  return { first, after, last };
});
check('مسح صفحة بيشتغل', guard.first.ok === true && guard.after.pages === 1, JSON.stringify(guard.first));
check('ومسح آخر صفحة مرفوض', guard.last.ok === false && guard.last.reason === 'lastPage', JSON.stringify(guard.last));

// Pages survive the save/load round trip.
const roundtrip = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage({ name: 'صفحة تالتة' });
  s.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 100, h: 100, fill: '#2b4bd9' });
  s.commit('p3');
  const de = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = de.modelDoc(s.doc);
  const pagesSaved = (snap.pages || []).map((p) => ({ name: p.name, layers: (p.layers || []).length }));
  const reloaded = de.validateDocument(JSON.parse(JSON.stringify(snap)));
  return {
    pagesSaved,
    reloadedPages: (reloaded.pages || []).length,
    reloadedLayers: reloaded.layers.length,
    names: (reloaded.pages || []).map((p) => p.name)
  };
});
check('الصفحات بتتحفظ في المشروع', roundtrip.pagesSaved.length >= 2, JSON.stringify(roundtrip.pagesSaved));
check('وبترجع بعد إعادة التحميل', roundtrip.reloadedPages >= 2, `${roundtrip.reloadedPages} صفحة`);
check('والاسم بيتحفظ', roundtrip.names.some((n) => /تالتة/.test(n)), roundtrip.names.join(' · '));

// The panel drives it.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('pages');
  await new Promise((r) => setTimeout(r, 600));
  const beforeCount = window.__pixexls.store.pageCount();
  document.querySelector('#pg-add').click();
  await new Promise((r) => setTimeout(r, 500));
  return {
    beforeCount,
    rows: document.querySelectorAll('[data-rename]').length,
    hasAdd: !!document.querySelector('#pg-add'),
    hasDup: !!document.querySelector('#pg-dup'),
    count: window.__pixexls.store.pageCount()
  };
});
check('لوحة الصفحات بتعرض الصفحات', panel.rows >= 3, `${panel.rows} صف`);
check('وفيها صفحة جديدة ونسخ', panel.hasAdd && panel.hasDup, '');
check('والزرار بيضيف فعلًا', panel.count === panel.beforeCount + 1, `${panel.beforeCount} → ${panel.count}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e144.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
