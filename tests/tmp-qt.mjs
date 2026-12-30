import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const out = await p.evaluate(() => [...document.querySelectorAll('[data-mqt]')].map((b) => {
  const r = b.getBoundingClientRect();
  return { label: b.textContent.trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height), disabled: b.disabled };
}));
console.log(JSON.stringify(out, null, 1));
await b.close();
