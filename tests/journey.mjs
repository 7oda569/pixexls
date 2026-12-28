import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Real user journey, measured: open → draw → add text → export. Prints timings and
// saves a screenshot so the result can be inspected, not just asserted.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const marks = {};
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxjourney-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
marks.navigated = Date.now() - t0;
await page.waitForFunction(() => window.__pixexls && window.__pixexls.store && window.__pixexls.store.doc, { timeout: 15000 });
marks.appReady = Date.now() - t0;

// draw a stroke with the brush
const canvasBox = await page.evaluate(() => {
  const c = document.querySelector('#canvas, canvas');
  const r = c.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
});
await page.keyboard.press('b');
await wait(300);
const strokeStart = Date.now();
await page.mouse.move(canvasBox.x + canvasBox.w * 0.3, canvasBox.y + canvasBox.h * 0.4);
await page.mouse.down();
for (let i = 0; i <= 20; i++) await page.mouse.move(canvasBox.x + canvasBox.w * (0.3 + i * 0.015), canvasBox.y + canvasBox.h * (0.4 + i * 0.008));
await page.mouse.up();
marks.stroke = Date.now() - strokeStart;
const painted = await page.evaluate(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.width > 400);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ink = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 20) ink++;
  return ink;
});

// add a text layer through the text panel
const textStart = Date.now();
await page.evaluate(() => window.__pixexls.store.addLayer('text', { text: 'مرحبا' }));
marks.addText = Date.now() - textStart;

// export a PNG
const exportStart = Date.now();
const exported = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const r = await store.exportTo('png', 0.92, { scale: 1, transparent: false });
  return { name: r };
});
marks.exportPng = Date.now() - exportStart;
await page.screenshot({ path: 'tests/shots/1090-journey.png' });
console.log(JSON.stringify({ marks, painted, exported, errors }, null, 1));
await browser.close();
