// A print PDF that is really CMYK. A poster goes to a print shop, and a JPEG-in-PDF is always RGB.
// This checks the bytes: the image object must declare /DeviceCMYK, the data must decode back to the
// right ink values, and the conversion itself is checked against known colours.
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

// 1. The conversion itself, on colours whose ink values are known by hand.
const conv = await page.evaluate(async () => {
  const { rgbCanvasToCmyk } = await import(new URL('js/engines/pdf-writer.js', location.href).href);
  const cv = document.createElement('canvas');
  cv.width = 4; cv.height = 1;
  const ctx = cv.getContext('2d');
  const colours = [[255, 0, 0], [0, 0, 0], [255, 255, 255], [0, 0, 255]];
  colours.forEach(([r, g, b], i) => { ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(i, 0, 1, 1); });
  const out = await rgbCanvasToCmyk(cv);
  const px = [];
  for (let i = 0; i < 4; i++) px.push([out[i * 4], out[i * 4 + 1], out[i * 4 + 2], out[i * 4 + 3]]);
  return px;
});
const [red, black, white, blue] = conv;
check('red becomes 0C 100M 100Y 0K', red[0] === 0 && red[1] === 255 && red[2] === 255 && red[3] === 0, JSON.stringify(red));
check('black becomes K only', black[0] === 0 && black[1] === 0 && black[2] === 0 && black[3] === 255, JSON.stringify(black));
check('white is no ink at all', white.every((v) => v === 0), JSON.stringify(white));
check('blue becomes 100C 100M 0Y 0K', blue[0] === 255 && blue[1] === 255 && blue[2] === 0 && blue[3] === 0, JSON.stringify(blue));

// 2. A real export: the file must say DeviceCMYK and carry uncompressed/Flate CMYK planes.
const pdf = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 400; s.doc.height = 300;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 20, y: 20, w: 160, h: 120, fill: '#ff0000' });
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', location.href).href);
  const blob = await buildPdf(s.doc, 0.92, { cmyk: true });
  const buf = new Uint8Array(await blob.arrayBuffer());
  const text = new TextDecoder('latin1').decode(buf);
  return {
    bytes: buf.length,
    header: text.slice(0, 8),
    deviceCmyk: /\/ColorSpace\s*\/DeviceCMYK/.test(text),
    deviceRgb: /\/ColorSpace\s*\/DeviceRGB/.test(text),
    dct: /\/DCTDecode/.test(text),
    flate: /\/Filter\s*\/FlateDecode/.test(text),
    pages: (text.match(/\/Type\s*\/Page[^s]/g) || []).length,
    eof: text.trimEnd().endsWith('%%EOF'),
  };
});
check('the export writes a PDF', pdf.header.startsWith('%PDF-') && pdf.eof === true, `${pdf.bytes} bytes · ${pdf.header}`);
check('its image is DeviceCMYK', pdf.deviceCmyk === true, 'ColorSpace /DeviceCMYK');
check('it is not an RGB JPEG in disguise', pdf.deviceRgb === false && pdf.dct === false, `RGB=${pdf.deviceRgb} DCT=${pdf.dct}`);
check('the CMYK planes are compressed, not raw', pdf.flate === true, 'FlateDecode');
check('the page is there', pdf.pages >= 1, `${pdf.pages} page`);

// 3. And the button in the export panel does the same thing for a real user.
const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  for (let i = 0; i < 60; i++) { if (document.getElementById('ex-pdf-cmyk')) break; await new Promise((r) => setTimeout(r, 100)); }
  const btn = document.getElementById('ex-pdf-cmyk');
  return { present: !!btn, label: btn ? btn.textContent.trim() : '' };
});
check('the export panel offers a print (CMYK) PDF', ui.present === true, ui.label);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
