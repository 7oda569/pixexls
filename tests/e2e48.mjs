import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6a E2E: layer bitmap caching (req. 117) — the same layer reuses one bitmap.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile48-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const out = await page.evaluate(async () => {
  const { layerBitmap } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const { store } = window.__pixexls;
  const text = store.addLayer('text');
  store.updateLayer(text.id, { text: 'كاش', size: 64 }, { label: 'text-edit', coalesce: false });
  const a1 = layerBitmap(text);
  const a2 = layerBitmap(text);
  const sameObject = a1 === a2;

  // changing the content must invalidate the cache (a NEW bitmap is produced)
  store.updateLayer(text.id, { text: 'كاش جديد' }, { label: 'text-edit', coalesce: false });
  const a3 = layerBitmap(text);
  const invalidated = a3 !== a2;

  // the shape layer cache behaves the same way
  const shape = store.addLayer('shape');
  const s1 = layerBitmap(shape);
  const s2 = layerBitmap(shape);
  store.updateLayer(shape.id, { fill: '#22d3ee' }, { label: 'shape-fill', coalesce: false });
  const s3 = layerBitmap(shape);
  return { sameObject, invalidated, shapeSame: s1 === s2, shapeInvalidated: s3 !== s2, layers: store.doc.layers.length };
});

check('نفس الطبقة بتعيد استخدام نفس البِتماب (كاش)', out.sameObject);
check('تغيير المحتوى بيلغي الكاش ويبني بِتماب جديد', out.invalidated);
check('كاش الأشكال شغال بنفس الطريقة', out.shapeSame);
check('تغيير لون الشكل بيلغي الكاش', out.shapeInvalidated);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
