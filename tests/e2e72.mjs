import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7e E2E: what the PDF and PSD exports really contain — checked byte by byte.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile72-')) });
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
  const a = store.addLayer('shape');
  store.updateLayer(a.id, { x: 60, y: 60, w: 260, h: 180, fill: '#8b5cf6' }, { coalesce: false });
  const b = store.addLayer('text');
  store.updateLayer(b.id, { text: 'Layer Two', size: 44, x: 80, y: 400 }, { coalesce: false });
  const c = store.addLayer('shape');
  store.updateLayer(c.id, { x: 400, y: 300, w: 120, h: 120, fill: '#22d3ee' }, { coalesce: false });
  store.updateLayer(c.id, { opacity: 0.5, blend: 'multiply' }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 500));
  return { layers: store.doc.layers.length, names: store.doc.layers.map((l) => l.name), w: store.doc.width, h: store.doc.height };
});
check('مستند بثلاث طبقات جاهز', built.layers === 3, built.names.join(' | '));

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
  const psd = await bytesOf((await engine.exportPsd(store.doc)).blob);
  const pdf = await bytesOf((await engine.exportPdf(store.doc)).blob);
  const ascii = (arr, from, len) => {
    let out = '';
    const end = Math.min(arr.length, from + len);
    for (let i = from; i < end; i += 4096) out += String.fromCharCode.apply(null, arr.slice(i, Math.min(i + 4096, end)));
    return out;
  };
  // PSD: header is '8BPS', version 1, 4 channels, height, width, depth 8
  const view = new DataView(psd.buffer);
  const header = {
    sig: ascii(psd, 0, 4),
    version: view.getUint16(4),
    channels: view.getUint16(12),
    height: view.getUint32(14),
    width: view.getUint32(18),
    depth: view.getUint16(22),
    mode: view.getUint16(24)
  };
  // layer count lives in the layer info section; count "8BIM" blocks as a cross-check
  let blocks = 0;
  const text = ascii(psd, 0, Math.min(psd.length, 400000));
  for (let i = 0; i + 4 <= text.length; i += 1) if (text.slice(i, i + 4) === '8BIM') blocks += 1;
  const hasNames = text.includes('Layer Two') || text.includes('Layer');
  const pdfText = ascii(pdf, 0, Math.min(pdf.length, 2000));
  return {
    psd: { bytes: psd.length, header, blocks, hasNames },
    pdf: {
      bytes: pdf.length,
      header: ascii(pdf, 0, 8),
      hasImage: /\/Subtype\s*\/Image/.test(pdfText),
      hasJpeg: /DCTDecode/.test(pdfText),
      pageBox: (/\/MediaBox\s*\[([^\]]+)\]/.exec(pdfText) || [])[1] || '',
      hasTextOperators: /\bBT\b/.test(pdfText)
    }
  };
});
check('PSD بتوقيع 8BPS وإصدار ١', out.psd.header.sig === '8BPS' && out.psd.header.version === 1, JSON.stringify(out.psd.header.sig));
check('PSD بمقاس المستند وعمق ٨ بت', out.psd.header.width === built.w && out.psd.header.height === built.h && out.psd.header.depth === 8, `${out.psd.header.width}×${out.psd.header.height} · ${out.psd.header.depth}bit · ${out.psd.header.mode}`);
check('PSD فيه بلوكات طبقات (8BIM)', out.psd.blocks >= built.layers, `${out.psd.blocks} بلوك`);
check('PSD فيه أسماء الطبقات', out.psd.hasNames, String(out.psd.hasNames));

check('PDF بتوقيع %PDF', out.pdf.header.startsWith('%PDF'), out.pdf.header.trim());
check('PDF فيه صورة مضغوطة JPEG', out.pdf.hasImage && out.pdf.hasJpeg, `${out.pdf.hasImage}/${out.pdf.hasJpeg}`);
const box = out.pdf.pageBox.trim().split(/\s+/).map(Number);
// A document pixel is a CSS pixel (96dpi) and the page is in points (72dpi), so the page is
// 0.75 of the pixel size on purpose (v0.54.0) — a 1080px canvas is a sane paper size, not a
// 15-inch page. The ratio has to survive too.
const ratioDoc = built.w / built.h, ratioPage = box[2] / box[3];
check('PDF بمقاس المستند (١ بكسل = ٠٫٧٥ نقطة زي ما هو مكتوب)', Math.abs(box[2] - built.w * 0.75) < 0.6 && Math.abs(box[3] - built.h * 0.75) < 0.6 && Math.abs(ratioDoc - ratioPage) < 0.01, `${out.pdf.pageBox} · doc ${built.w}×${built.h}`);
check('PDF مش نص قابل للتحديد (صورة مسطّحة) — حد معلن', out.pdf.hasTextOperators === false, String(out.pdf.hasTextOperators));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/770-pdf-psd.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
