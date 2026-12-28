import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Mobile journey: open on a phone-sized viewport, draw with touch-like pointer input,
// and check the canvas is actually usable (not covered by chrome).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxmob-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls && window.__pixexls.store && window.__pixexls.store.doc, { timeout: 15000 });
await wait(900);
const info = await page.evaluate(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.width > 300);
  const r = c.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  return {
    canvas: { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left) },
    viewport: { vw, vh },
    canvasFits: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= vh + 1 && r.left >= 0 && r.right <= vw + 1,
    horizScroll: document.documentElement.scrollWidth > vw + 1
  };
});
// draw with touch events
await page.touchscreen.tap(Math.round(info.canvas.left + info.canvas.w / 2), Math.round(info.canvas.top + info.canvas.h / 2));
await wait(300);
await page.screenshot({ path: 'tests/shots/1100-mobile.png' });
console.log(JSON.stringify({ info, errors }, null, 1));
await browser.close();
