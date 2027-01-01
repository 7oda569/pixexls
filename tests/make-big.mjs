import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8124/', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const store = window.__pixexls.store;
  const base = new URL('.', location.href).href;
  const { exportPsd } = await import(`${base}js/engines/export-engine.js`);
  // Incompressible noise: three full-artboard layers so the PSD lands in the tens of megabytes.
  for (let k = 0; k < 3; k += 1) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
    const x = c.getContext('2d');
    const img = x.createImageData(1080, 1080);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = (Math.random() * 256) | 0; img.data[i + 1] = (Math.random() * 256) | 0; img.data[i + 2] = (Math.random() * 256) | 0; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    store.addImageLayer(c.toDataURL('image/png'), 1080, 1080, `ضوضاء ${k}`);
    await w(200);
  }
  store.commit('big', { coalesce: false }); await w(800);
  const blob = (await exportPsd(store.doc, { compressed: true })).blob;
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  const chunk = 8192;
  for (let i = 0; i < buf.length; i += chunk) s += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
  return { b64: btoa(s), size: buf.length };
});
fs.writeFileSync('/downloads/big-check.psd', Buffer.from(out.b64, 'base64'));
console.log('size', out.size);
await b.close();
