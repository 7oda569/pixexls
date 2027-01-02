import puppeteer from 'puppeteer-core';
const BASE = 'https://7oda569.github.io/pixexls';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
for (const [name, w, h] of [['desk', 1280, 900], ['tab', 768, 1024], ['mob', 390, 844]]) {
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: w, height: h, isMobile: name === 'mob', hasTouch: name !== 'desk' });
  await p.goto(`${BASE}/?cb=${Date.now()}${name}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 2000));
  const info = await p.evaluate(async () => {
    const wt = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('#fr-skip')?.click(); await wt(400);
    await window.__pixexls.ui.openSheet('patterns'); await wt(1200);
    const cards = [...document.querySelectorAll('#pt-list .group')].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width), Math.round(r.height)]; });
    // Nothing may sit under the fold or off-screen horizontally.
    const off = cards.filter(([, w, h]) => w < 120 || h < 60).length;
    const wide = document.querySelector('.sheet-body')?.scrollWidth || 0;
    return { cards: cards.slice(0, 3), off, wide, vw: innerWidth };
  });
  console.log(name, JSON.stringify(info));
  await p.screenshot({ path: `/downloads/patterns-${name}-0149-77.png` });
  await p.close();
}
await b.close();
