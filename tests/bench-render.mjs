import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Render benchmark (used to measure selective-rendering work, req. 289).
// Prints the median time for a full composite of a 12-layer document.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxbench-')) });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1600));
const out = await page.evaluate(async () => {
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const { store } = window.__pixexls;
  // build a 12-layer document with mixed content
  for (let i = 0; i < 6; i += 1) {
    const t = store.addLayer('text');
    store.updateLayer(t.id, { text: `طبقة ${i}`, size: 48 + i * 4, x: 40 + i * 30, y: 60 + i * 40 }, { label: 'text-edit', coalesce: false });
    const s = store.addLayer('shape');
    store.updateLayer(s.id, { x: 100 + i * 20, y: 120 + i * 30, w: 200, h: 160, fill: ['#8b5cf6', '#22d3ee', '#f59e0b'][i % 3] }, { label: 'shape-fill', coalesce: false });
  }
  const doc = store.doc;
  const canvas = document.createElement('canvas');
  canvas.width = doc.width; canvas.height = doc.height;
  const ctx = canvas.getContext('2d');
  const times = [];
  for (let i = 0; i < 25; i += 1) {
    const t0 = performance.now();
    renderDocument(doc, ctx, { scale: 0.5 });
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { layers: doc.layers.length, median: times[Math.floor(times.length / 2)], min: times[0], max: times[times.length - 1] };
});
console.log(JSON.stringify(out));
await browser.close();
