import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4j E2E: layer search and quick filters in the layers panel.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile23-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1400);

// a mixed set of layers: two named rasters, a text layer, a shape, one hidden, one locked
await page.evaluate(() => {
  const store = window.__pixexls.store;
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const a = store.addLayer('raster', { name: 'خلفية غامقة' });
  const b = store.addLayer('raster', { name: 'صورة المنتج' });
  const t = store.addLayer('text');
  store.updateLayer(t.id, { text: 'عرض خاص', name: 'عنوان العرض' }, { label: 'setup', coalesce: false });
  const sh = store.addLayer('shape');
  store.updateLayer(sh.id, { name: 'زر الشراء' }, { label: 'setup', coalesce: false });
  store.updateLayer(a.id, { visible: false }, { label: 'setup', coalesce: false });
  store.updateLayer(b.id, { locked: true }, { label: 'setup', coalesce: false });
  store.commit('setup-layers');
});
await wait(800);

await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(800);
const ui = await page.evaluate(() => ({
  search: !!document.querySelector('#layer-search'),
  chips: [...document.querySelectorAll('[data-filter]')].map((b) => b.dataset.filter),
  rows: document.querySelectorAll('.layer-item').length
}));
check('layers panel has a search box and the quick filters', ui.search && ui.chips.length === 7 && ui.rows === 4, JSON.stringify(ui));

// counts on the chips match the document
const chipCounts = await page.evaluate(() => {
  const counts = window.__pixexls.store.layerFilterCounts();
  return counts;
});
check('the filter counts match the layers', chipCounts.all === 4 && chipCounts.hidden === 1 && chipCounts.locked === 1 && chipCounts.text === 1 && chipCounts.shape === 1, JSON.stringify(chipCounts));

// search by name
await page.type('#layer-search', 'المنتج');
await wait(700);
const searched = await page.evaluate(() => ({
  rows: [...document.querySelectorAll('.layer-item .layer-name')].map((n) => n.textContent),
  summary: document.querySelector('.small-note')?.textContent || ''
}));
check('searching by name narrows the list to the matching layer', searched.rows.length === 1 && searched.rows[0].includes('المنتج'), JSON.stringify(searched));
await page.screenshot({ path: `${SHOTS}/210-layer-search.png` });

// clear the search, then use the hidden filter
await page.evaluate(() => {
  const input = document.querySelector('#layer-search');
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(700);
await page.click('[data-filter="hidden"]');
await wait(700);
const hiddenOnly = await page.evaluate(() => ({
  rows: [...document.querySelectorAll('.layer-item .layer-name')].map((n) => n.textContent),
  active: document.querySelector('[data-filter="hidden"]').classList.contains('on')
}));
check('the hidden filter shows only hidden layers', hiddenOnly.rows.length === 1 && hiddenOnly.rows[0].includes('خلفية') && hiddenOnly.active, JSON.stringify(hiddenOnly));

// locked filter
await page.click('[data-filter="locked"]');
await wait(700);
const lockedOnly = await page.evaluate(() => [...document.querySelectorAll('.layer-item .layer-name')].map((n) => n.textContent));
check('the locked filter shows only locked layers', lockedOnly.length === 1 && lockedOnly[0].includes('المنتج'), JSON.stringify(lockedOnly));

// text and shape filters
await page.click('[data-filter="text"]');
await wait(600);
const textOnly = await page.evaluate(() => [...document.querySelectorAll('.layer-item .layer-name')].map((n) => n.textContent));
check('the text filter shows only text layers', textOnly.length === 1 && textOnly[0].includes('عنوان'), JSON.stringify(textOnly));
await page.click('[data-filter="shape"]');
await wait(600);
const shapeOnly = await page.evaluate(() => [...document.querySelectorAll('.layer-item .layer-name')].map((n) => n.textContent));
check('the shape filter shows only shape layers', shapeOnly.length === 1 && shapeOnly[0].includes('زر'), JSON.stringify(shapeOnly));

// a filter that matches nothing shows the empty state, not a blank panel
await page.evaluate(() => {
  const input = document.querySelector('#layer-search');
  input.value = 'zzzz';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(700);
const empty = await page.evaluate(() => ({
  rows: document.querySelectorAll('.layer-item').length,
  note: [...document.querySelectorAll('.small-note')].map((n) => n.textContent).join(' | ')
}));
check('an empty result shows a clear message instead of a blank list', empty.rows === 0 && empty.note.includes('مفيش'), JSON.stringify(empty));

// filters do not change the document, and back on "all" everything is there again
const docUntouched = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.evaluate(() => {
  const input = document.querySelector('#layer-search');
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(500);
await page.click('[data-filter="all"]');
await wait(700);
const restored = await page.evaluate(() => ({
  rows: document.querySelectorAll('.layer-item').length,
  layers: window.__pixexls.store.doc.layers.length
}));
check('clearing the filter brings the full list back and never touched the document', docUntouched === 4 && restored.rows === 4 && restored.layers === 4, JSON.stringify(restored));

// the filter still works together with multi-select
await page.click('#layer-multi');
await wait(500);
await page.evaluate(() => { window.__pixexls.store.clearLayerSelection(); window.__pixexls.ui.openSheet('layers'); });
await wait(600);
await page.evaluate(() => document.querySelector('.layer-item').click());
await wait(500);
const withMulti = await page.evaluate(() => ({
  selected: window.__pixexls.store.selectedLayerIds.length,
  rows: document.querySelectorAll('.layer-item').length
}));
check('multi-select keeps working while filters are in use', withMulti.selected >= 1 && withMulti.rows === 4, JSON.stringify(withMulti));

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
