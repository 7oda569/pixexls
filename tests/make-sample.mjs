// Builds a small PSD from the published editor: three visible layers, one hidden, one layer hanging
// outside the artboard, one text layer — enough that an outside reader has something to show.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 3000));
const b64 = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  const base = new URL('.', location.href).href;
  const { exportPsd } = await import(`${base}js/engines/export-engine.js`);
  const paint = (size, hue) => {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const x = c.getContext('2d');
    for (let i = 0; i < size; i += 20) { x.fillStyle = `hsl(${(hue + i) % 360},70%,55%)`; x.fillRect(0, i, size, 20); }
    return c.toDataURL('image/png');
  };
  store.addImageLayer(paint(500, 20), 500, 500, 'خلفية');
  const a = store.addImageLayer(paint(400, 120), 400, 400, 'طبقة فوق');
  a.x = 120; a.y = 150;
  const hid = store.addImageLayer(paint(300, 240), 300, 300, 'طبقة مخفية');
  hid.visible = false;
  const out = store.addImageLayer(paint(300, 300), 300, 300, 'برّا اللوحة');
  out.x = 900; out.y = 900;
  const t = store.doc.layers[0];
  store.commit('sample', { coalesce: false }); await w(900);
  const blob = (await exportPsd(store.doc, { compressed: true })).blob;
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 1) s += String.fromCharCode(buf[i]);
  return { b64: btoa(s), size: buf.length, layers: store.doc.layers.map((l) => l.name) };
});
fs.writeFileSync('/downloads/clean-check.psd', Buffer.from(b64.b64, 'base64'));
console.log(JSON.stringify({ size: b64.size, layers: b64.layers }));
await b.close();
