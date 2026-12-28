import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7d E2E: SVG export fidelity — vector shapes stay vector, text stays real
// text, gradients become defs, rasters embed, and the file actually renders.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile71-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const built = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const shape = store.addLayer('shape');
  store.updateLayer(shape.id, { x: 80, y: 80, w: 300, h: 200, fill: '#8b5cf6', radius: 12 }, { coalesce: false });
  const grad = store.addLayer('shape');
  store.updateLayer(grad.id, { x: 80, y: 320, w: 300, h: 200, fill: '#22d3ee' }, { coalesce: false });
  store.updateLayer(grad.id, { gradient: { type: 'linear', angle: 45, from: '#8b5cf6', to: '#22d3ee' } }, { coalesce: false });
  const text = store.addLayer('text');
  store.updateLayer(text.id, { text: 'نص حقيقي في SVG', size: 42, x: 420, y: 120, w: 500, h: 90, fill: '#ffffff' }, { coalesce: false });
  const path = store.addLayer('path');
  await new Promise((r) => setTimeout(r, 400));
  // an image layer so the export has a raster to embed
  const cv = document.createElement('canvas');
  cv.width = 40; cv.height = 40;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#f59e0b'; cx.fillRect(0, 0, 40, 40);
  store.addImageLayer(cv.toDataURL('image/png'), 40, 40, 'probe');
  await new Promise((r) => setTimeout(r, 700));
  return { layers: store.doc.layers.map((l) => l.type) };
});
check('مستند فيه كل الأنواع جاهز', built.layers.length >= 4, built.layers.join(','));

const svg = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const { blob } = await engine.exportSvg(store.doc);
  const text = await blob.text();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const parseError = !!doc.querySelector('parsererror');
  // does it actually render?
  const img = new Image();
  const url = URL.createObjectURL(blob);
  const rendered = await new Promise((resolve) => {
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
  let pixels = null;
  if (rendered) {
    const cv = document.createElement('canvas');
    cv.width = rendered.w; cv.height = rendered.h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1;
    pixels = n;
  }
  URL.revokeObjectURL(url);
  return {
    bytes: blob.size,
    parseError,
    hasRect: /<rect/.test(text),
    hasText: /<text[\s>]/.test(text),
    hasTspan: /<tspan/.test(text),
    hasGradient: /<linearGradient|<radialGradient/.test(text),
    hasPath: /<path/.test(text),
    hasImage: /<image[^>]+xlink:href="data:image\/png;base64,/.test(text) || /<image[^>]+href="data:image\/png;base64,/.test(text),
    arabic: text.includes('نص حقيقي في SVG'),
    rendered,
    pixels
  };
});
check('SVG سليم كـXML (مفيش parsererror)', !svg.parseError, `bytes=${svg.bytes}`);
check('الأشكال فضلت فيكتور (rect)', svg.hasRect, String(svg.hasRect));
check('النص فضل نص حقيقي (text + tspan)', svg.hasText && svg.hasTspan, `${svg.hasText}/${svg.hasTspan}`);
check('النص العربي مكتوب صح جوه الملف', svg.arabic, String(svg.arabic));
check('التدرج اتحول لـdefs', svg.hasGradient, String(svg.hasGradient));
check('الصورة اترسمت base64 جوه الـSVG', svg.hasImage, String(svg.hasImage));
check('الملف بيرسم فعلًا (مش نص فاضي)', !!svg.rendered && svg.pixels > 1000, `${svg.rendered?.w}×${svg.rendered?.h} · ${svg.pixels}px`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/760-svg-export.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
