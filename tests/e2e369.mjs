// Decisive test: does the app's own text renderer draw "الزمالك" the same pixels as a plain
// HTML span using the same font (Cairo 400), same size? Screenshots both elements, then the
// caller compares the PNGs with PIL. Same shape -> it is the font. Different -> it is us.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 700, height: 900, deviceScaleFactor: 1 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2000));

const info = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/text-engine.js', location.href).href);
  const TEXT = 'الزمالك';
  const SIZE = 120;
  // 1. our renderer, exactly as the app calls it
  const layer = { text: TEXT, font: 'Cairo', size: SIZE, color: '#000000', align: 'center', direction: 'rtl',
    lineHeight: 1.4, w: 620, h: 240, bold: false, italic: false, letterSpacing: 0, verticalAlign: 'middle' };
  const ours = mod.renderTextLayer(layer);
  ours.id = 'ours';
  ours.style.cssText = 'display:block;background:#fff;border:0';
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#fff';
  document.body.appendChild(ours);
  // 2. plain HTML span, same font/size/weight, same box
  const box = document.createElement('div');
  box.id = 'dombox';
  box.style.cssText = `width:620px;height:240px;background:#fff;display:flex;align-items:center;justify-content:center;font:400 ${SIZE}px Cairo,sans-serif;color:#000`;
  const span = document.createElement('span');
  span.textContent = TEXT;
  box.appendChild(span);
  document.body.appendChild(box);
  await document.fonts.load(`400 ${SIZE}px Cairo`, TEXT);
  await document.fonts.ready;
  const loaded = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
  return { text: TEXT, size: SIZE, loaded, oursW: ours.width, oursH: ours.height };
});
await new Promise(r => setTimeout(r, 300));
const shot = async (sel, path) => { const el = await page.$(sel); await el.screenshot({ path }); };
fs.mkdirSync('/downloads/span-test', { recursive: true });
await shot('#ours', '/downloads/span-test/ours.png');
await shot('#dombox', '/downloads/span-test/dom.png');
console.log(JSON.stringify({ ...info, errs }, null, 1));
await browser.close();
