import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(),'pxhb-')), protocolTimeout: 120000 });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0,200)));
page.on('console', (m) => console.log('LOG', m.text().slice(0,300)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
const out = await page.evaluate(async () => {
  const t0 = performance.now();
  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
  await loadScript('/vendor/harfbuzz/hbjs.js');
  await loadScript('/vendor/harfbuzz/hb.js');
  const hbjs = window.hbjs;
  const instance = await window.createHarfBuzz({ locateFile: (f) => '/vendor/harfbuzz/' + f });
  const hb = hbjs(instance);
  const fontBytes = new Uint8Array(await (await fetch('/vendor/fonts/Amiri-Regular.ttf')).arrayBuffer());
  const blob = hb.createBlob(fontBytes);
  const face = hb.createFace(blob, 0);
  const font = hb.createFont(face);
  font.setScale(1000, 1000);
  const shape = (text) => {
    const buf = hb.createBuffer();
    buf.addText(text);
    buf.guessSegmentProperties();
    hb.shape(font, buf);
    const glyphs = buf.json();
    buf.destroy();
    return glyphs;
  };
  const cases = ['لا إله إلا الله', 'مُحَمَّد', 'الله', '٠١٢٣', 'مـــد', 'Pixexls عربي'];
  const rows = cases.map((t) => {
    const g = shape(t);
    const advance = g.reduce((s, x) => s + (x.ax || 0), 0);
    return { text: t, chars: [...t].length, glyphs: g.length, advance, ids: g.slice(0, 8).map((x) => x.g), clusters: g.slice(0, 8).map((x) => x.cl) };
  });
  return { ms: Math.round(performance.now() - t0), upem: face.upem, rows };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
