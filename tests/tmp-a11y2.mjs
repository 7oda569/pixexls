import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
await p.setViewport({ width: 1280, height: 900 });
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await p.evaluate(() => document.querySelector('#fr-skip')?.click());
await new Promise(r=>setTimeout(r,700));
console.log(JSON.stringify(await p.evaluate(() => {
  const el = document.querySelector('#pp-w');
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width>0&&r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'; };
  const allInputs = [...document.querySelectorAll('input,select,textarea')];
  return {
    ppExists: !!el,
    ppParent: el?.parentElement?.tagName + '.' + el?.parentElement?.className,
    ppInLabel: !!el?.closest('label'),
    inputs: allInputs.length,
    visibleInputs: allInputs.filter(vis).length,
    buttons: [...document.querySelectorAll('button')].length,
    visibleButtons: [...document.querySelectorAll('button')].filter(vis).length,
    smallUnder24: [...document.querySelectorAll('button,[role=button]')].filter(vis).filter(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)<24;}).length,
    small24to44: [...document.querySelectorAll('button,[role=button]')].filter(vis).filter(e=>{const r=e.getBoundingClientRect();const m=Math.min(r.width,r.height);return m>=24&&m<44;}).length
  };
})));
await b.close();
