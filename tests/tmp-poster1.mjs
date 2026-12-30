import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await p.screenshot({ path: '/downloads/u1-open.png' });
const homeBtn = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button, .mnav')].filter(x => x.offsetParent);
  return btns.map(x => ({ id: x.id, t: (x.textContent||'').trim().slice(0,24), cls: x.className.slice(0,30) })).slice(0,30);
});
console.log('VISIBLE BUTTONS', JSON.stringify(homeBtn));
await b.close();
