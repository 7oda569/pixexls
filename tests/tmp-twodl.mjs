import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/twodl';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const cdp = await p.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('https://7oda569.github.io/pixexls/', { waitUntil: 'load' });
await p.evaluate(() => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); } catch {} });
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2600));
const exportPng = async (label) => {
  const before = fs.readdirSync(DL).length;
  const menu = await p.evaluate(() => { const b = document.getElementById('btn-menu'); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  await p.mouse.click(menu.x, menu.y);
  await new Promise(r => setTimeout(r, 800));
  const btn = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent).find(x => (x.textContent||'').trim().includes('تصدير PNG')); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  await p.mouse.click(btn.x, btn.y);
  for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 500)); if (fs.readdirSync(DL).length > before) break; }
  console.log(label, 'files now:', fs.readdirSync(DL).length);
};
await exportPng('first PNG');
await exportPng('second PNG');
console.log('final:', JSON.stringify(fs.readdirSync(DL)));
await b.close();
