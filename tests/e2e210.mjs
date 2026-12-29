// Applying a style to a whole selection: effect presets and text styles land on every selected
// layer in one undo step, and layers that cannot take it are left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile210-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const ids = await page.evaluate(() => {
  const { store } = window.__pixexls;
  try { localStorage.removeItem('pixexls.effectPresets.v1'); localStorage.removeItem('pixexls.textStyles.v1'); } catch {}
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const a = store.addLayer('shape', { shape: 'rect', name: 'أ' });
  const b = store.addLayer('shape', { shape: 'rect', name: 'ب' });
  const c = store.addLayer('text', { name: 'ج', text: 'نص' });
  store.multiSelectMode = true;
  store.selectedLayerIds = [a.id, b.id, c.id];
  store.setActiveLayer(a.id);
  return { a: a.id, b: b.id, c: c.id };
});

// effects preset on the whole selection, one undo step
const applied = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const mod = window.__pixexls;
  const res = store.applyEffectsTo(store.selectionIds(), { shadow: { on: true, color: '#000000', blur: 24, dx: 0, dy: 12, opacity: 0.45 } });
  const shadows = store.doc.layers.map((l) => !!(l.effects && l.effects.shadow && l.effects.shadow.on));
  return { res, shadows, historyDepth: store.history ? store.history.stack.length : null };
});
check('التأثير اتطبّق على كل المحدد', applied.res.ok && applied.res.count === 3 && applied.shadows.every(Boolean), JSON.stringify(applied.res));

await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await wait(500);
const undone = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => !!(l.effects && l.effects.shadow && l.effects.shadow.on)));
check('تراجع واحد شال التأثير من التلاتة', undone.every((x) => x === false), undone.join(','));

// text style on the selection: only the text layer takes it
const textRes = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const res = store.applyTextStyleTo(store.selectionIds(), { font: 'Amiri', size: 96, color: '#e8b464', align: 'right' });
  const layers = store.doc.layers.map((l) => ({ type: l.type, size: l.size, font: l.font }));
  return { res, layers };
});
check('ستايل النص راح على طبقة النص بس', textRes.res.ok && textRes.res.count === 1, JSON.stringify(textRes.res));
const textLayer = textRes.layers.find((l) => l.type === 'text');
check('وطبقة النص فعلاً اتغيّرت', textLayer.size === 96 && textLayer.font === 'Amiri', JSON.stringify(textLayer));
check('والأشكال ما اتغيّرتش', textRes.layers.filter((l) => l.type === 'shape').every((l) => l.size === undefined || l.size === null),
  JSON.stringify(textRes.layers.filter((l) => l.type === 'shape')));

// the panel path: a chip says how many layers it hit
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
await page.evaluate(() => document.querySelector('[data-fx-preset="builtin-warm-glow"]').click());
await wait(600);
const note = await page.evaluate(() => ({
  text: document.querySelector('#fx-preset-note')?.textContent || '',
  glow: window.__pixexls.store.doc.layers.filter((l) => l.effects && l.effects.glow && l.effects.glow.on).length
}));
check('الزرار في اللوحة بيطبّق على المحدد ويقول العدد', /٣|3/.test(note.text) && note.glow === 3, `${note.text} · ${note.glow} طبقة`);

// nothing selected beyond the active layer: still works, count 1
const single = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.selectedLayerIds = [];
  store.multiSelectMode = false;
  const res = store.applyEffectsTo(store.selectionIds(), { stroke: { on: true, color: '#ffffff', width: 4 } });
  return res;
});
check('من غير تحديد بيتطبّق على الطبقة النشطة بس', single.ok && single.count === 1, JSON.stringify(single));

// a layer-less document says so instead of throwing
const empty = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const res = store.applyEffectsTo([], { shadow: { on: true } });
  return res;
});
check('بدون طبقات بيرجع سبب مش استثناء', empty.ok === false && empty.reason === 'noLayers', JSON.stringify(empty));

await page.screenshot({ path: '/downloads/batch-styles-210.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
