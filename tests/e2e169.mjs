// Watermark size + PDF quality E2E: the size slider really changes how much of the page the mark
// covers, and the quality number in the panel now drives the JPEG inside the PDF too.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile169-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const sizes = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { exportImage } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const ink = (canvas) => {
    const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) n += 1;
    return n;
  };
  const small = await exportImage(s.doc, 'png', 0.9, { watermark: { text: 'مسودة', size: 0.03 } });
  const big = await exportImage(s.doc, 'png', 0.9, { watermark: { text: 'مسودة', size: 0.15 } });
  const clamped = await exportImage(s.doc, 'png', 0.9, { watermark: { text: 'مسودة', size: 0.9 } });
  return { small: ink(small.canvas), big: ink(big.canvas), clamped: ink(clamped.canvas), size: big.canvas.width };
});
check('حجم صغير = حبر أقل من حجم كبير', sizes.big > sizes.small * 1.5, `${sizes.small} → ${sizes.big} بكسل`);
check('الحجم بيتقصّ عند ٢٠٪ (مش بيغطّي الصفحة)', sizes.clamped > 0 && sizes.clamped < sizes.size * sizes.size, `${sizes.clamped} بكسل على ${sizes.size}×${sizes.size}`);

const pdfQ = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // quality only shows on real pixels: a noisy photo-like layer instead of a blank page
  const noise = document.createElement('canvas');
  noise.width = 420; noise.height = 420;
  const g = noise.getContext('2d');
  const img = g.createImageData(420, 420);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    img.data[i] = v; img.data[i + 1] = (v * 0.7) | 0; img.data[i + 2] = (v * 0.4) | 0; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  await new Promise((r) => setTimeout(r, 50));
  s.addImageLayer(noise.toDataURL('image/png'), 420, 420, 'صورة');
  await new Promise((r) => setTimeout(r, 400));
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const low = await buildPdf(s.doc, 0.35, {});
  const high = await buildPdf(s.doc, 0.95, {});
  return { low: low.size, high: high.size };
});
check('جودة أقل = PDF أصغر', pdfQ.high > pdfQ.low * 1.3, `0.35 → ${pdfQ.low} بايت · 0.95 → ${pdfQ.high} بايت`);

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const size = document.querySelector('#ex-wm-size');
  const label = document.querySelector('#ex-wm-size-label');
  const text = document.querySelector('#ex-wm-text');
  const q = document.querySelector('#ex-jpg-q');
  if (!size || !q) return { has: false };
  text.value = 'عيّنة';
  text.dispatchEvent(new Event('input'));
  size.value = '12';
  size.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 200));
  const opts = window.__pixexls.ui.exportOpts || {};
  return {
    has: true, wmSize: opts.watermark?.size, label: label?.textContent || '',
    qualityLabel: q.closest('.row')?.textContent?.trim() || '',
    quality: q.value
  };
});
check('في شريط حجم للعلامة المائية', ui.has === true && Math.abs(ui.wmSize - 0.12) < 0.001, `${ui.wmSize}`);
check('والرقم بيتحدّث جنبه', ui.label === '12%', ui.label);
check('خانة الجودة بتقول JPG وPDF', /PDF/.test(ui.qualityLabel), ui.qualityLabel.slice(0, 40));

const wired = await page.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const captured = [];
  const real = ui.exportAs.bind(ui);
  ui.exportAs = async (format, quality) => { captured.push({ format, quality }); };
  document.querySelector('#ex-jpg-q').value = '55';
  document.querySelector('#ex-pdf').click();
  document.querySelector('#ex-jpg').click();
  await new Promise((r) => setTimeout(r, 300));
  ui.exportAs = real;
  return { pdf: captured.find((c) => c.format === 'pdf') || null, jpg: captured.find((c) => c.format === 'jpg') || null };
});
check('زرار PDF بيبعت رقم الجودة المكتوب', wired.pdf && Math.abs(wired.pdf.quality - 0.55) < 0.001, JSON.stringify(wired.pdf));
check('وزرار JPG بيبعت نفس الرقم', wired.jpg && Math.abs(wired.jpg.quality - 0.55) < 0.001, JSON.stringify(wired.jpg));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
