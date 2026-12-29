import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await p.evaluate(() => document.querySelector('#fr-skip')?.click());
await new Promise(r=>setTimeout(r,600));
await p.evaluate(() => { const s = window.__pixexls.store; const l = s.addLayer('raster', { name: 'x' }); s.selectedLayerIds=[l.id]; s.setTool('brush'); });
await new Promise(r=>setTimeout(r,600));
const info = await p.evaluate(() => {
  const bar = document.querySelector('#options-bar');
  const chain = [];
  let el = bar;
  while (el && el !== document.documentElement) { const r = el.getBoundingClientRect(); chain.push(`${el.id || el.className}=${Math.round(r.width)}x${Math.round(r.height)}`); el = el.parentElement; }
  const r = bar.getBoundingClientRect();
  const cs = getComputedStyle(bar);
  return { chain, rect: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }, css: { display: cs.display, pos: cs.position, overflow: cs.overflow, minH: cs.minHeight }, html: bar.innerHTML.slice(0, 80), right: document.querySelector('.right-panel, #right-panel, aside')?.id || null };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
