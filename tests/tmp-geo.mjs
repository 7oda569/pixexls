import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const geo = await p.evaluate(() => {
  window.__pixexls.shell.openTimeline();
  const wrap = document.querySelector('.tl-grain');
  const inp = document.getElementById('tl-grain');
  const val = document.getElementById('tl-grain-val');
  const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { wrap: r(wrap), input: r(inp), value: r(val), wrapStyle: getComputedStyle(wrap).display, inputType: inp.type, labelText: wrap.textContent.trim().slice(0, 30) };
});
console.log(JSON.stringify(geo));
await b.close();
