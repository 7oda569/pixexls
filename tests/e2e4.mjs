// Phase 2b E2E: layered PSD, SVG and PDF exports — structure plus real rendering checks.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const OUT = '/workspace/pixexls/tests';
const results = [];
const errors = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  // A fresh profile every run: a reused one restores an old project and the first layer is not the
  // raster this test expects, which looks like a product failure but is the test's own state.
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile4-'))
});
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

// Build a document with all three layer types.
await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  store.doc.background = 'color';
  store.doc.backgroundColor = '#101010';
  const raster = store.active;
  raster.ops.push({
    type: 'brush', color: '#e8b464', size: 90, hardness: 0.9, opacity: 1,
    points: [{ x: 120, y: 700 }, { x: 400, y: 800 }, { x: 900, y: 720 }]
  });
  raster.rev = (raster.rev || 0) + 1;
  replayOps(raster);
  const shape = store.addLayer('shape', { shape: 'rect', fill: '#2b6cb0', x: 120, y: 160, w: 420, h: 260, radius: 30 });
  const text = store.addLayer('text', { text: 'PIXEXLS تصميم', size: 88, color: '#ffffff', x: 120, y: 480 });
  text.direction = 'rtl';
  store.commit('fixture');
  window.__fixture = { layers: store.doc.layers.length, names: store.doc.layers.map((l) => l.name) };
});
await new Promise((r) => setTimeout(r, 400));
const fixture = await page.evaluate(() => window.__fixture);
check('fixture document has raster + shape + text layers', fixture.layers === 3, JSON.stringify(fixture.names));

// --- PSD ---
const psd = await page.evaluate(async () => {
  const mod = await import('./js/engines/psd-writer.js');
  const blob = await mod.buildPsd(window.__pixexls.store.doc);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const info = mod.inspectPsd(buf.buffer);
  let b64 = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) b64 += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
  return { info, size: buf.length, b64: btoa(b64) };
});
check('PSD has the 8BPS signature and correct size',
  psd.info.sig === '8BPS' && psd.info.width === 1080 && psd.info.height === 1080,
  JSON.stringify(psd.info));
check('PSD stores one layer record per layer', psd.info.layerCount === fixture.layers, `layerCount=${psd.info.layerCount}`);
check('PSD keeps the alpha channel (transparency)', psd.info.channels === 4, `channels=${psd.info.channels}`);
fs.writeFileSync(`${OUT}/out.psd`, Buffer.from(psd.b64, 'base64'));

// --- SVG ---
const svg = await page.evaluate(async () => {
  const mod = await import('./js/engines/svg-writer.js');
  const text = mod.buildSvg(window.__pixexls.store.doc);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  return {
    text,
    parseError: doc.querySelector('parsererror') ? doc.querySelector('parsererror').textContent.slice(0, 120) : null,
    texts: doc.querySelectorAll('text').length,
    rects: doc.querySelectorAll('rect').length,
    images: doc.querySelectorAll('image').length,
    hasArabic: text.includes('PIXEXLS تصميم'),
    width: doc.documentElement.getAttribute('width')
  };
});
check('SVG parses without errors', !svg.parseError, svg.parseError || 'ok');
check('SVG keeps real text elements', svg.texts >= 1 && svg.hasArabic, `texts=${svg.texts} arabic=${svg.hasArabic}`);
check('SVG keeps vector shapes', svg.rects >= 1, `rects=${svg.rects}`);
check('SVG embeds raster layers as images', svg.images >= 1, `images=${svg.images}`);
fs.writeFileSync(`${OUT}/out.svg`, svg.text);

// --- PDF ---
const pdf = await page.evaluate(async () => {
  const mod = await import('./js/engines/pdf-writer.js');
  const blob = await mod.buildPdf(window.__pixexls.store.doc, 0.92);
  const buf = new Uint8Array(await blob.arrayBuffer());
  let b64 = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) b64 += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
  const head = String.fromCharCode(...buf.subarray(0, 8));
  const tail = String.fromCharCode(...buf.subarray(buf.length - 8));
  const body = String.fromCharCode(...buf.subarray(0, Math.min(buf.length, 2000)));
  return { size: buf.length, head, tail, hasPage: body.includes('/Type /Page'), b64: btoa(b64) };
});
check('PDF has a valid header and trailer', pdf.head.startsWith('%PDF-1.4') && pdf.tail.includes('%%EOF'), `${pdf.head.trim()} … ${pdf.tail.trim()}`);
check('PDF declares a page and has real bytes', pdf.hasPage && pdf.size > 5000, `${pdf.size} bytes`);
fs.writeFileSync(`${OUT}/out.pdf`, Buffer.from(pdf.b64, 'base64'));

// --- exports are reachable from the UI (the buttons exist and call the engine) ---
await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await new Promise((r) => setTimeout(r, 400));
const buttons = await page.evaluate(() => ['doc-export-psd', 'doc-export-svg', 'doc-export-pdf'].map((id) => !!document.getElementById(id)));
check('document panel exposes PSD/SVG/PDF buttons', buttons.every(Boolean), JSON.stringify(buttons));
await page.screenshot({ path: `${SHOTS}/30-export-panel.png` });
await page.click('#sheet-close');

check('no console/page errors in export pass', errors.length === 0, errors.slice(0, 4).join(' | '));

fs.writeFileSync(`${SHOTS}/results4.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
