// Phase 12b E2E: diagnosis and suggestions in the panel — measured findings, before/after preview,
// and an Apply that goes through the store (so it is undoable).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile130-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

// a design with real problems: an element at the edge, a tiny text, two near-aligned shapes
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.addLayer('shape', { shape: 'rect', x: 4, y: 500, w: 300, h: 200, fill: '#333333' });
  s.addLayer('shape', { shape: 'rect', x: 306, y: 500, w: 300, h: 200, fill: '#444444' });
  s.addLayer('text', { text: 'نص صغير', x: 40, y: 40, w: 200, h: 30, size: 8, color: '#111111' });
});

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('analysis');
  await new Promise((r) => setTimeout(r, 1500));
  const diag = document.querySelector('#an-diag');
  const fixes = document.querySelector('#an-fixes');
  return {
    diagVisible: !document.querySelector('#an-diag-group').hidden,
    diagText: (diag && diag.textContent) || '',
    fixCount: fixes ? fixes.querySelectorAll('[data-apply]').length : 0,
    fixText: (fixes && fixes.textContent) || ''
  };
});
check('قسم التشخيص بيظهر', panel.diagVisible === true, String(panel.diagVisible));
check('وبيلاقي العنصر اللازق في الحد', /عنصر لازق في الحد/.test(panel.diagText), panel.diagText.slice(0, 40));
check('وبيلاقي النص الصغير', /نص صغير على الموبايل/.test(panel.diagText), (panel.diagText.match(/نص صغير[^\n]{0,20}/) || [''])[0]);
check('وبيلاقي المحاذاة شبه المتطابقة', /محاذاة شبه متطابقة/.test(panel.diagText), '');
check('وكل بند فيه ثقة مكتوبة', /ثقة/.test(panel.diagText), '');
check('وفيه اقتراحات جاهزة', panel.fixCount >= 1, `${panel.fixCount} اقتراح`);

// preview shows before → after without touching the document
const preview = await page.evaluate(async () => {
  const before = window.__pixexls.store.doc.layers.map((l) => l.x).join(',');
  document.querySelector('[data-preview]').click();
  await new Promise((r) => setTimeout(r, 300));
  const after = window.__pixexls.store.doc.layers.map((l) => l.x).join(',');
  const box = document.querySelector('[id^="fix-preview-"]');
  return { text: (box && box.textContent) || '', same: before === after };
});
check('المعاينة بتعرض قبل وبعد', /→/.test(preview.text), preview.text.slice(0, 60));
check('والمعاينة مابتغيّرش المستند', preview.same === true, String(preview.same));

// apply moves the layers and is undoable
const applied = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.map((l) => l.x);
  const depthBefore = store.historyState().depth;
  document.querySelector('[data-apply]').click();
  await new Promise((r) => setTimeout(r, 1500));
  const after = store.doc.layers.map((l) => l.x);
  const depthAfter = store.historyState().depth;
  const status = (document.querySelector('#an-status') || {}).textContent || '';
  store.undo();
  await new Promise((r) => setTimeout(r, 300));
  const undone = store.doc.layers.map((l) => l.x);
  return { before, after, depthBefore, depthAfter, status, undone, canUndo: JSON.stringify(before) === JSON.stringify(undone) };
});
check('«طبّق» بيحرّك الطبقات فعلاً', JSON.stringify(applied.before) !== JSON.stringify(applied.after), `${applied.before.slice(-3)} → ${applied.after.slice(-3)}`);
check('والتطبيق بيبقى خطوة واحدة في التاريخ', applied.depthAfter > applied.depthBefore, `${applied.depthBefore} → ${applied.depthAfter}`);
check('وUndo بيرجّع التصميم زي ما كان', applied.canUndo === true, String(applied.canUndo));
check('واللوحة بتقول اللي حصل', /اتطبّق|طبّقت|اتطبّق على/.test(applied.status), applied.status.slice(0, 50));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
