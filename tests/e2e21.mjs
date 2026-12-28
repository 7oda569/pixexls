import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 4h E2E: text letter spacing, line spacing and vertical alignment.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile21-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1400);

// one Arabic text layer on a clean document
const layerId = await page.evaluate(() => {
  const store = window.__pixexls.store;
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  const l = store.addLayer('text');
  store.updateLayer(l.id, { text: 'بيكسلز', font: 'Cairo', size: 120, color: '#ffffff', align: 'center', w: 800, h: 400, x: 140, y: 340 }, { label: 'setup', coalesce: false });
  store.commit('setup-text');
  return l.id;
});
await wait(900);

// ink bounding box of the text layer, measured from real pixels
const inkBox = () => page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  const c = document.createElement('canvas');
  c.width = layer.w; c.height = layer.h;
  const ctx = c.getContext('2d');
  ctx.drawImage(window.__pixexls.renderTextLayerForTest ? window.__pixexls.renderTextLayerForTest(layer) : layer._textCanvas || document.createElement('canvas'), 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (let y = 0; y < c.height; y += 1) {
    for (let x = 0; x < c.width; x += 1) {
      if (d[(y * c.width + x) * 4 + 3] > 30) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, maxX, minY, maxY, w: maxX - minX + 1, h: maxY - minY + 1, boxW: c.width, boxH: c.height };
});

const base = await inkBox();
check('the Arabic text renders with real ink', base.w > 100 && base.h > 60, JSON.stringify(base));

await page.evaluate(() => window.__pixexls.ui.openSheet('text'));
await wait(700);
const controls = await page.evaluate(() => ({
  track: !!document.querySelector('#txt-track'),
  line: !!document.querySelector('#txt-line'),
  valign: !!document.querySelector('#txt-valign')
}));
check('text sheet has letter spacing, line spacing and vertical align', controls.track && controls.line && controls.valign, JSON.stringify(controls));
check('the sheet explains that connected Arabic keeps its shape', await page.evaluate(() => !!document.querySelector('#txt-track-note')));

// letter spacing is measured on a Latin line, where spacing applies per letter
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { text: 'PIXELS', letterSpacing: 0 }, { label: 'text-value', coalesce: false });
});
await wait(900);
const latinBase = await inkBox();
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { letterSpacing: 40 }, { label: 'text-track', coalesce: false });
});
await wait(900);
const tracked = await inkBox();
check('letter spacing widens the line', tracked.w > latinBase.w * 1.25, `${latinBase.w} → ${tracked.w}`);
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { text: 'بيكسلز', letterSpacing: 0 }, { label: 'text-value', coalesce: false });
});
await wait(900);
await page.screenshot({ path: `${SHOTS}/190-letter-spacing.png` });

// back to normal, then two lines with more line spacing
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { letterSpacing: 0, text: 'بيكسلز\nتصميم' }, { label: 'text-value', coalesce: false });
});
await wait(900);
const twoLines = await inkBox();
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { lineHeight: 2.2 }, { label: 'text-line', coalesce: false });
});
await wait(900);
const spacedLines = await inkBox();
check('line spacing grows the block of two lines', spacedLines.h > twoLines.h * 1.2, `${twoLines.h} → ${spacedLines.h}`);

// vertical alignment moves the block inside its box
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { lineHeight: 1.35, verticalAlign: 'top' }, { label: 'text-valign', coalesce: false });
});
await wait(900);
const topBox = await inkBox();
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { verticalAlign: 'bottom' }, { label: 'text-valign', coalesce: false });
});
await wait(900);
const bottomBox = await inkBox();
check('vertical align top pins the text to the top of the layer', topBox.minY < 40, `top ink starts at ${topBox.minY}`);
check('vertical align bottom pins the text to the bottom', bottomBox.maxY > bottomBox.boxH - 40 && bottomBox.minY > topBox.minY, `bottom ink ends at ${bottomBox.maxY} of ${bottomBox.boxH}`);
await page.screenshot({ path: `${SHOTS}/191-text-align.png` });

// settings survive save + reload and reach the export render
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.doc.layers.find((x) => x.type === 'text');
  store.updateLayer(l.id, { letterSpacing: 18, verticalAlign: 'middle' }, { label: 'text-track', coalesce: false });
});
await wait(1200);
await page.reload({ waitUntil: 'networkidle2' });
await wait(1700);
const afterReload = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'text');
  return { track: l.letterSpacing, valign: l.verticalAlign, text: l.text };
});
check('spacing and alignment are saved with the project', afterReload.track === 18 && afterReload.valign === 'middle' && afterReload.text.includes('\n'), JSON.stringify(afterReload));

const exportInk = await page.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const store = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = store.doc.width; c.height = store.doc.height;
  const ctx = c.getContext('2d');
  renderDocument(store.doc, ctx, { scale: 1 });
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 30) n += 1;
  return n;
});
check('the export render includes the styled text', exportInk > 3000, `${exportInk} ink pixels`);

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
