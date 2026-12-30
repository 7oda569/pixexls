import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('https://7oda569.github.io/pixexls/index.html', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));
const o = await p.evaluate(() => ({
  canvasWrap: !!document.getElementById('canvas-wrap'),
  view: !!document.getElementById('view'),
  rectTool: !!document.querySelector('[data-tool="select-rect"]'),
  tools: [...document.querySelectorAll('[data-tool]')].map(e => e.getAttribute('data-tool')).slice(0, 12),
  wrapRect: (document.getElementById('canvas-wrap')||{getBoundingClientRect:()=>({x:0,y:0,width:0,height:0})}).getBoundingClientRect().width
}));
console.log(JSON.stringify(o));
await b.close();
