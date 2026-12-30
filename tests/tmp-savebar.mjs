import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/savebar';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const cdp = await p.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: DL, eventsEnabled: true });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); } catch {} });
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const menu = await p.evaluate(() => { const b = document.getElementById('btn-menu'); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
await p.mouse.click(menu.x, menu.y); await new Promise(r => setTimeout(r, 800));
const btn = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent).find(x => (x.textContent||'').trim().includes('تصدير PNG')); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
await p.mouse.click(btn.x, btn.y); await new Promise(r => setTimeout(r, 2500));
const info = await p.evaluate(() => {
  const bar = document.getElementById('save-again');
  const panel = document.getElementById('mobile-editor-panel');
  const br = bar.getBoundingClientRect(); const pr = panel.getBoundingClientRect();
  const under = document.elementsFromPoint(br.left + br.width/2, br.top + br.height/2).slice(0,3).map(x => x.id || x.className || x.tagName);
  // what does the bar cover?
  const covered = [];
  for (const el of document.querySelectorAll('#mep-body button, #mep-body input, #mobile-editor-panel button')) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const cx = r.left + r.width/2, cy = r.top + r.height/2;
    if (cx >= br.left && cx <= br.right && cy >= br.top && cy <= br.bottom) covered.push((el.id || el.textContent || '').trim().slice(0, 18));
  }
  return { bar: { top: Math.round(br.top), bottom: Math.round(br.bottom) }, panelTop: Math.round(pr.top), under, covered: covered.slice(0, 8) };
});
console.log(JSON.stringify(info));
await p.screenshot({ path: '/downloads/savebar.png' });
await b.close();
