import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
let js = 0, bytes = 0;
p.on('response', async (r) => { const u = r.url(); if (/\.js(\?|$)/.test(u)) { js++; try { bytes += (await r.buffer()).length; } catch {} } });
await p.setViewport({ width: 1280, height: 860 });
const t0 = Date.now();
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 25000 });
const ready = Date.now() - t0;
const m = await p.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];
  return { fcp: Math.round(fcp?.startTime || 0), dcl: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0) };
});
console.log(JSON.stringify({ jsFiles: js, jsKB: Math.round(bytes / 1024), uiReadyMs: ready, ...m }));
await b.close();
