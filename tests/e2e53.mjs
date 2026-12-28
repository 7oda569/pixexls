import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6g E2E: timeline frames survive saving the project and reopening it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile53-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const shape = store.addLayer('shape');
  store.updateLayer(shape.id, { x: 120, y: 120, w: 180, h: 180, fill: '#f59e0b' }, { label: 'shape-fill', coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(shape.id, { x: 620 }, { label: 'layer-props', coalesce: false });
  store.saveCurrentFrame();
  store.tweenFrames(0, 1, 2, 'linear');
  const before = store.frames().length;

  // round-trip through the project model (what save/reopen uses)
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const snap = modelDoc(store.doc);
  const json = JSON.stringify(snap);
  const back = validateDocument(JSON.parse(json));
  const framesAfter = (back.frames || []).length;
  const firstLayerX = back.frames?.[0]?.snap?.layers?.find((l) => l.id === shape.id)?.x;
  const lastFrame = back.frames?.[back.frames.length - 1]?.snap?.layers?.find((l) => l.id === shape.id)?.x;
  return { before, framesAfter, firstLayerX, lastFrame, jsonSize: json.length };
});

check('الإطارات بتتحفظ في ملف المشروع', out.framesAfter === out.before, `${out.before} → ${out.framesAfter}`);
check('حالة كل إطار محفوظة جواها (مش أسماء بس)', out.firstLayerX === 120 && out.lastFrame === 620, `first=${out.firstLayerX} last=${out.lastFrame}`);
check('الحجم معقول (مش بينفخ الملف) ', out.jsonSize < 200000, `${Math.round(out.jsonSize / 1024)} KB`);

// and the app keeps working after the round-trip
const stillWorks = await page.evaluate(async () => {
  const { validateDocument, modelDoc } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const { store } = window.__pixexls;
  const back = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { layers: back.layers.length, frames: (back.frames || []).length };
});
check('المستند بعد الرحلة سليم (طبقات + إطارات)', stillWorks.layers > 0 && stillWorks.frames > 0, JSON.stringify(stillWorks));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
