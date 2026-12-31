// Opening a PDF someone else made. The honest contract, measured:
//  - a PDF with a page image (our own export, a scan, most client files) opens as ONE flat layer with
//    the real page size and real pixels;
//  - the UI says it is flat and that the text is not editable;
//  - a vector-only PDF is refused with its reason, never as a blank page.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// 1. Make a real PDF with the app's own writer, then read it back.
const roundTrip = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 400; s.doc.height = 300;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 30, y: 30, w: 200, h: 150, fill: '#e11d48' });
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', location.href).href);
  const blob = await buildPdf(s.doc, 0.92, {});
  const file = new File([blob], 'client.pdf', { type: 'application/pdf' });
  const before = s.doc.layers.length;
  const ui = window.__pixexls.ui;
  const res = await ui.importImageFile(file);
  const layers = s.doc.layers.map((l) => ({ type: l.type, w: Math.round(l.w), h: Math.round(l.h) }));
  // The page image itself, straight from the reader, so the pixels are checked where they are produced.
  const { readPdfPageImage } = await import(new URL('js/engines/pdf-reader.js', location.href).href);
  const direct = await readPdfPageImage(file);
  let ink = 0;
  if (direct.ok) {
    const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = direct.dataUrl; });
    if (img) {
      const cv = document.createElement('canvas');
      cv.width = 80; cv.height = 60;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, 80, 60);
      const px = ctx.getImageData(0, 0, 80, 60).data;
      for (let i = 0; i < px.length; i += 4) if (px[i] < 240 || px[i + 1] < 240 || px[i + 2] < 240) ink += 1;
    }
  }
  return { res, added: s.doc.layers.length - before, layers, ink, toast: (document.getElementById('toast') || {}).textContent || '' };
});
check('a PDF with a page image imports as a layer', roundTrip.added === 1 && roundTrip.res.ok === true, JSON.stringify(roundTrip.res).slice(0, 120));
// The page image keeps its own resolution (800×600), and the layer is placed to fill the canvas the
// user has open (400×300) — both facts are checked, so neither is assumed.
check('the page image keeps its resolution', roundTrip.res.width === 800 && roundTrip.res.height === 600, `${roundTrip.res.width}×${roundTrip.res.height}`);
check('the layer fills the open canvas', roundTrip.layers.some((l) => Math.abs(l.w - 400) < 4 && Math.abs(l.h - 300) < 4), JSON.stringify(roundTrip.layers.slice(-1)));
check('the page image carries the drawing', roundTrip.ink > 200, `${roundTrip.ink} non-white pixels`);
check('the app says it is a flat page, not editable text', /مسطّح|flat/i.test(roundTrip.toast) && /مش قابلة للتعديل|not editable/i.test(roundTrip.toast), roundTrip.toast.trim().slice(0, 90));

// 2. A vector-only PDF (text drawing commands, no image) must be refused with a reason.
const vector = await page.evaluate(async () => {
  const pdf = ['%PDF-1.4', '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >> endobj',
    '4 0 obj << /Length 44 >> stream', 'BT /F1 18 Tf 20 100 Td (Hello) Tj ET', 'endstream endobj',
    'trailer << /Root 1 0 R >>', '%%EOF'].join('\n');
  const file = new File([pdf], 'vector.pdf', { type: 'application/pdf' });
  const before = window.__pixexls.store.doc.layers.length;
  const res = await window.__pixexls.ui.importImageFile(file);
  return { res, added: window.__pixexls.store.doc.layers.length - before };
});
check('a vector PDF is refused, not opened blank', vector.res.ok === false && vector.res.reason === 'vectorPdf', JSON.stringify(vector.res).slice(0, 140));
check('nothing was added to the document', vector.added === 0, `${vector.added} layers`);
check('the refusal names the real reason', /متجه|vector/i.test(vector.res.message || ''), (vector.res.message || '').slice(0, 80));

// 3. A file that is not a PDF at all is refused as such.
const bogus = await page.evaluate(async () => {
  const file = new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])], 'x.pdf', { type: 'application/pdf' });
  const res = await window.__pixexls.ui.importImageFile(file);
  return res;
});
check('a file that only claims to be a PDF is refused', bogus.ok === false, `${bogus.reason}`);

// 4. Our own CMYK print PDF must come back too: the reader has to understand raw DeviceCMYK planes,
// not only JPEG pages.
const cmyk = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', location.href).href);
  const blob = await buildPdf(s.doc, 0.92, { cmyk: true });
  const file = new File([blob], 'print.pdf', { type: 'application/pdf' });
  const { readPdfPageImage } = await import(new URL('js/engines/pdf-reader.js', location.href).href);
  const res = await readPdfPageImage(file);
  if (!res.ok) return { res };
  const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = res.dataUrl; });
  let red = 0, white = 0;
  if (img) {
    const cv = document.createElement('canvas');
    cv.width = 80; cv.height = 60;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, 80, 60);
    const px = ctx.getImageData(0, 0, 80, 60).data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] > 180 && px[i + 1] < 90 && px[i + 2] < 110) red += 1;
      else if (px[i] > 240 && px[i + 1] > 240 && px[i + 2] > 240) white += 1;
    }
  }
  return { res, red, white };
});
check('a CMYK print PDF opens too (raw planes, not just JPEG)', cmyk.res.ok === true && cmyk.res.kind === 'raw-devicecmyk', JSON.stringify({ ok: cmyk.res.ok, kind: cmyk.res.kind }));
check('the CMYK page keeps its colour', cmyk.red > 100, `${cmyk.red} red pixels · ${cmyk.white} white`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
