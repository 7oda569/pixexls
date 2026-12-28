import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9o E2E: the layered and vector exports are what they claim — a PSD with one
// layer record per layer, and an SVG whose text is real text you can select.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile110-')) });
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
  store.newDocument({ name: 'layers', width: 400, height: 300, background: 'white' });
  store.addLayer('text', { text: 'نص عربي', color: '#111111', size: 48, x: 30, y: 40 });
  store.addLayer('shape', { shape: 'rect', x: 200, y: 150, w: 80, h: 60, fill: '#3366ff' });
  const psd = await E.exportPsd(store.doc);
  const svg = await E.exportSvg(store.doc);
  const bytes = new Uint8Array(await psd.blob.arrayBuffer());
  const dv = new DataView(bytes.buffer);
  const u32 = (o) => dv.getUint32(o);
  // walk the PSD header → colour mode → image resources → layer and mask info
  let off = 26;
  off += 4 + u32(off);
  off += 4 + u32(off);
  off += 4;
  const layerInfoLen = u32(off);
  off += 4;
  const layerCount = Math.abs(dv.getInt16(off));
  const svgText = await svg.blob.text();
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const texts = [...doc.querySelectorAll('text')].map((t) => t.textContent);
  return {
    layers: store.doc.layers.length,
    psdLayers: layerCount,
    layerInfoLen,
    svgHasText: texts.length,
    svgStrings: texts,
    svgParseError: doc.querySelector('parsererror') ? 'parseerror' : '',
    svgImages: doc.querySelectorAll('image').length,
    psdBytes: bytes.length,
    svgBytes: svgText.length
  };
});
check('الـPSD فيه سجل طبقة لكل طبقة', out.psdLayers === out.layers, `${out.psdLayers} سجل / ${out.layers} طبقة`);
check('الـPSD فيه قسم طبقات حقيقي مش صورة مسطّحة', out.layerInfoLen > 1000, `${out.layerInfoLen} بايت`);
check('الـSVG بيتقرأ XML سليم', out.svgParseError === '', out.svgParseError);
check('الـSVG فيه نص حقيقي (مش مسارات)', out.svgHasText >= 1 && out.svgStrings.join(' ').includes('نص عربي'), JSON.stringify(out.svgStrings));
check('الـSVG فيه صورة للطبقة الراستر', out.svgImages >= 1, String(out.svgImages));
check('الملفين بحجم معقول', out.psdBytes > 10000 && out.svgBytes > 1000, `${out.psdBytes} / ${out.svgBytes}`);
await page.screenshot({ path: 'tests/shots/1170-psd-svg.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
