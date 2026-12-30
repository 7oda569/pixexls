// Item 118 — the file formats the app accepts. Real files through the real import path: a GIF, an SVG
// and a BMP must each land as a layer with a usable size; a TIFF must be refused with a message that
// names the reason, not silence.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const tryImport = (kind) => page.evaluate(async (k) => {
  const ui = window.__pixexls.ui;
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  const toFile = (dataUrl, name, type) => {
    const bin = atob(dataUrl.split(',')[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], name, { type });
  };
  let file;
  if (k === 'gif') file = toFile('data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'dot.gif', 'image/gif');
  if (k === 'bmp') {
    // 2x2 24-bit BMP, built by hand so the bytes are a real BMP.
    const w = 2, h = 2, rowSize = Math.ceil((24 * w) / 32) * 4, size = 54 + rowSize * h;
    const b = new Uint8Array(size);
    b[0] = 0x42; b[1] = 0x4d; b[2] = size & 255; b[3] = (size >> 8) & 255;
    b[10] = 54; b[14] = 40; b[18] = w; b[22] = h; b[26] = 1; b[28] = 24;
    file = new File([b], 'dot.bmp', { type: 'image/bmp' });
  }
  if (k === 'svg') file = new File([new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#e11d48"/></svg>')], 'box.svg', { type: 'image/svg+xml' });
  if (k === 'tiff') file = new File([new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00])], 'scan.tiff', { type: 'image/tiff' });
  const res = await ui.importImageFile(file);
  const after = s.doc.layers.length;
  const layer = s.doc.layers[s.doc.layers.length - 1];
  const toast = (document.getElementById('toast') || {}).textContent || '';
  return { res, added: after - before, size: layer ? [Math.round(layer.w), Math.round(layer.h)] : null, toast: toast.trim().slice(0, 60) };
}, kind);

for (const kind of ['gif', 'bmp', 'svg']) {
  const r = await tryImport(kind);
  check(`a ${kind.toUpperCase()} imports as a layer`, r.added === 1 && r.res.ok === true, JSON.stringify({ added: r.added, size: r.size }));
  check(`the ${kind.toUpperCase()} layer has a usable size`, !!r.size && r.size[0] > 0 && r.size[1] > 0, JSON.stringify(r.size));
}
const tiff = await tryImport('tiff');
check('a TIFF is refused instead of silently ignored', tiff.added === 0 && tiff.res.ok === false, JSON.stringify({ added: tiff.added, reason: tiff.res.reason }));
check('the refusal says something to the user', tiff.toast.length > 0, tiff.toast);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
