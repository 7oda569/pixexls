import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2600));
const d = await p.evaluate(() => { const b=[...document.querySelectorAll('#first-run button')].find(x=>/متشوفهاش/.test(x.textContent)); if(!b) return null; const r=b.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; });
if (d) { await p.mouse.click(d.x, d.y); await new Promise(r=>setTimeout(r,800)); }
const info = await p.evaluate(() => {
  const home = document.getElementById('home-screen');
  const grid = document.querySelector('.mqt-grid');
  const r = home ? home.getBoundingClientRect() : null;
  const g = grid ? grid.getBoundingClientRect() : null;
  return { screen: document.getElementById('app').dataset.screen, home: r && {w:Math.round(r.width),h:Math.round(r.height)}, grid: g && {w:Math.round(g.width),h:Math.round(g.height)}, hidden: home ? home.hidden : null };
});
console.log(JSON.stringify(info));
await p.screenshot({ path: '/downloads/mobile-home.png' });
await b.close();
