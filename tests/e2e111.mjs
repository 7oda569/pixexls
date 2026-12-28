import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9p E2E: project files from other versions still open, and broken ones are refused
// with a reason instead of a half-loaded document.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile111-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/export-engine.js', location.href).href);

  // a file shaped like an older release: no groups, no audio, layers without groupHidden
  const legacy = {
    app: 'pixexls', kind: 'project', formatVersion: 0,
    document: {
      name: 'ملف قديم', width: 500, height: 400, background: 'color', backgroundColor: '#ffffff',
      layers: [
        { id: 'l1', type: 'raster', name: 'خلفية', x: 0, y: 0, w: 500, h: 400, ops: [], visible: true, opacity: 1 },
        { id: 'l2', type: 'text', name: 'نص', text: 'قديم', x: 20, y: 30, w: 300, h: 120, size: 40, color: '#000000', visible: true }
      ]
    }
  };
  const legacyResult = await store.importProjectFile(JSON.stringify(legacy));
  const legacyDoc = { name: store.doc.name, layers: store.doc.layers.length, text: (store.doc.layers.find((l) => l.type === 'text') || {}).text, groups: Array.isArray(store.doc.groups) };

  // a round trip through the app's own project file
  store.addLayer('shape', { shape: 'circle', x: 10, y: 10, w: 40, h: 40 });
  const blob = E.projectFileBlob(store.doc);
  const text = await blob.text();
  const before = store.doc.layers.length;
  const roundTrip = await store.importProjectFile(text);
  const afterRoundTrip = store.doc.layers.length;

  // broken files: each must be refused with a reason, leaving the open document alone
  const keep = store.doc.layers.length;
  const noSize = await store.importProjectFile(JSON.stringify({ app: 'pixexls', kind: 'project', document: { name: 'x', width: 0, height: 0, layers: [] } }));
  const noLayers = await store.importProjectFile(JSON.stringify({ app: 'pixexls', kind: 'project', document: { name: 'x', width: 100, height: 100 } }));
  const notJson = await store.importProjectFile('{oops');
  const wrongApp = await store.importProjectFile(JSON.stringify({ app: 'other', kind: 'project', document: { width: 10, height: 10, layers: [] } }));
  return {
    legacyResult, legacyDoc,
    roundTrip, before, after: afterRoundTrip,
    keep, afterBroken: store.doc.layers.length,
    noSize, noLayers, notJson, wrongApp
  };
});
check('ملف مشروع من إصدار قديم بيفتح', out.legacyResult.ok && out.legacyDoc.layers === 2 && out.legacyDoc.text === 'قديم', JSON.stringify(out.legacyDoc));
check('والحقول الجديدة بتتملي لوحدها', out.legacyDoc.groups === true, String(out.legacyDoc.groups));
check('تصدير ثم استيراد بيرجّع نفس الطبقات', out.roundTrip.ok && out.after === out.before, `${out.before} → ${out.after}`);
check('ملف بمقاس صفر بيترفض بسببه', out.noSize.ok === false && !!out.noSize.reason, JSON.stringify(out.noSize));
check('ملف من غير طبقات بيترفض', out.noLayers.ok === false && out.noLayers.reason === 'bad layers', String(out.noLayers.reason));
check('نص مش JSON بيترفض', out.notJson.ok === false && out.notJson.reason === 'notJson', String(out.notJson.reason));
check('ملف تطبيق تاني بيترفض', out.wrongApp.ok === false, String(out.wrongApp.reason));
check('والمستند المفتوح مااتغيّرش بعد كل الملفات الغلط', out.afterBroken === out.keep, `${out.keep} → ${out.afterBroken}`);
await page.screenshot({ path: 'tests/shots/1180-project-files.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
