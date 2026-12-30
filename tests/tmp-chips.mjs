import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); } catch {} });
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const t = await p.evaluate(() => { const b = [...document.querySelectorAll('.mep-tab')].find(x => (x.textContent||'').trim() === 'فلاتر'); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
await p.mouse.click(t.x, t.y);
await new Promise(r => setTimeout(r, 900));
const info = await p.evaluate(() => {
  const body = document.getElementById('mep-body');
  const br = body.getBoundingClientRect();
  const chips = [...document.querySelectorAll('#mep-body [data-flt]')].map(x => { const r = x.getBoundingClientRect(); return { k: x.dataset.flt, top: Math.round(r.top), bottom: Math.round(r.bottom), inside: r.top >= br.top - 1 && r.bottom <= br.bottom + 1 }; });
  return { panel: { top: Math.round(br.top), bottom: Math.round(br.bottom), h: Math.round(br.height), scrollH: body.scrollHeight, clientH: body.clientHeight, overflow: getComputedStyle(body).overflowY }, chips };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
