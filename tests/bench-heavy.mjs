import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Heavy-document benchmark: how long a full composite takes with 50 layers, and
// how long a brush stroke takes on top of that. Prints real medians.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxbenchheavy-')) });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1600));
const out = await page.evaluate(async () => {
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  for (let i = 0; i < 25; i += 1) {
    const s = store.addLayer('shape');
    store.updateLayer(s.id, { x: (i * 37) % 900, y: (i * 53) % 900, w: 120, h: 90, fill: ['#8b5cf6', '#22d3ee', '#f59e0b'][i % 3], rotation: i }, { coalesce: false });
    const t = store.addLayer('text');
    store.updateLayer(t.id, { text: `نص ${i}`, size: 32, x: (i * 41) % 800, y: (i * 29) % 800 }, { coalesce: false });
  }
  const doc = store.doc;
  const canvas = document.createElement('canvas');
  canvas.width = doc.width; canvas.height = doc.height;
  const ctx = canvas.getContext('2d');
  const measure = (n = 30) => {
    const times = [];
    for (let i = 0; i < n; i += 1) {
      const t0 = performance.now();
      renderDocument(doc, ctx, { scale: 0.5 });
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    return { median: +times[Math.floor(times.length / 2)].toFixed(2), p95: +times[Math.floor(times.length * 0.95)].toFixed(2) };
  };
  const heavy = measure();
  // viewport-limited render (what the canvas view really shows when zoomed in)
  const zoomed = [];
  for (let i = 0; i < 30; i += 1) {
    const t0 = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 400, 300);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 400, 300);
    ctx.clip();
    renderDocument(doc, ctx, { scale: 1 });
    ctx.restore();
    zoomed.push(performance.now() - t0);
  }
  zoomed.sort((a, b) => a - b);
  return { layers: doc.layers.length, full: heavy, viewport400: +zoomed[15].toFixed(2) };
});
console.log(JSON.stringify(out));
await browser.close();
