import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 860 });
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,600));
await p.evaluate(() => window.__pixexls.shell.setBottomTab('timeline'));
await new Promise(r=>setTimeout(r,400));
console.log(JSON.stringify(await p.evaluate(() => {
  const btn = document.querySelector('#tl-preview');
  const r = btn.getBoundingClientRect();
  const el = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
  return { hit: el ? `${el.tagName}#${el.id}.${el.className}`.slice(0,80) : null, isBtn: el === btn };
})));
await b.close();
