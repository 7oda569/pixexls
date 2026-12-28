import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9n E2E: exported files are real files — correct magic bytes, and the PDF is a
// printable page at a sane physical size with a sharp embedded image.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile109-')) });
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
  store.newDocument({ name: 'فحص', width: 300, height: 200, background: 'white' });
  store.addLayer('text', { text: 'Pixexls فحص', color: '#111111', size: 60, x: 20, y: 70 });
  const head = async (blob, n = 8) => {
    const b = new Uint8Array(await blob.slice(0, n).arrayBuffer());
    return Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join(' ');
  };
  const png = await E.exportImage(store.doc, 'png', 0.92, { scale: 1 });
  const pdf = await E.exportPdf(store.doc, 0.92);
  const psd = await E.exportPsd(store.doc);
  const svg = await E.exportSvg(store.doc);
  const pdfText = await pdf.blob.text();
  const box = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdfText);
  const imgDims = /\/Width (\d+) \/Height (\d+)/.exec(pdfText);
  const inkOf = async (blob) => {
    const bmp = await createImageBitmap(blob);
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 200) ink++;
    return ink;
  };
  return {
    pngInk: await inkOf(png.blob),
    png: await head(png.blob), pdf: await head(pdf.blob), psd: await head(psd.blob),
    svgStarts: (await svg.blob.text()).slice(0, 60),
    pdfBox: box ? [Number(box[1]), Number(box[2])] : null,
    pdfImage: imgDims ? [Number(imgDims[1]), Number(imgDims[2])] : null,
    sizes: { png: png.blob.size, pdf: pdf.blob.size, psd: psd.blob.size, svg: svg.blob.size }
  };
});
check('PNG بيبدأ ببصمة PNG الحقيقية', out.png.startsWith('89 50 4e 47'), out.png);
check('PDF بيبدأ بـ%PDF', out.pdf.startsWith('25 50 44 46'), out.pdf);
check('PSD بيبدأ بـ8BPS', out.psd.startsWith('38 42 50 53'), out.psd);
check('SVG بيبدأ بـ<svg', /<svg/.test(out.svgStarts), out.svgStarts.slice(0, 24));
check('مقاس صفحة الـPDF منطقي (بكسل = ٧٥٪ نقطة)', out.pdfBox && Math.abs(out.pdfBox[0] - 225) < 2 && Math.abs(out.pdfBox[1] - 150) < 2, JSON.stringify(out.pdfBox));
check('والصورة جوه الـPDF بدقة مضاعفة', out.pdfImage && out.pdfImage[0] === 600 && out.pdfImage[1] === 400, JSON.stringify(out.pdfImage));
check('النص بيطلع في التصدير فعلًا (بكسل مش وعد)', out.pngInk > 500, `${out.pngInk} بكسل`);
check('كل ملف ليه حجم حقيقي', Object.values(out.sizes).every((s) => s > 500), JSON.stringify(out.sizes));
await page.screenshot({ path: 'tests/shots/1160-exports.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
