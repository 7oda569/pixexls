import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
for (const vp of [{w:390,h:844},{w:1280,h:900}]) {
  const p = await b.newPage();
  await p.setBypassServiceWorker(true).catch(()=>{});
  await p.setViewport({ width: vp.w, height: vp.h });
  await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
  await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
  await p.evaluate(() => document.querySelector('#fr-skip')?.click());
  await new Promise(r=>setTimeout(r,700));
  const info = await p.evaluate(() => {
    const rail = document.getElementById('toolbar');
    const stage = document.getElementById('stage');
    const r = rail?.getBoundingClientRect();
    const s = stage?.getBoundingClientRect();
    const btns = rail ? rail.querySelectorAll('button').length : 0;
    const lastBtn = rail?.querySelector('button:last-of-type')?.getBoundingClientRect();
    return {
      rail: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      stage: s ? { w: Math.round(s.width), h: Math.round(s.height) } : null,
      buttons: btns,
      freeBottom: r && lastBtn ? Math.round(r.y + r.height - (lastBtn.y + lastBtn.height)) : null,
      strip: !!document.getElementById('strip-open'),
      quick: document.querySelectorAll('.quick-tools button, #quick-tools button').length
    };
  });
  console.log(vp.w + 'x' + vp.h, JSON.stringify(info));
  await p.close();
}
await b.close();
