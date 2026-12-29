import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await p.evaluate(() => document.querySelector('#fr-skip')?.click());
await new Promise(r=>setTimeout(r,500));
const out = await p.evaluate(async () => {
  let err = null;
  try { await window.__pixexls.shell.ui.openSheet('smartLayout'); } catch (e) { err = String(e && e.message || e); }
  await new Promise(r=>setTimeout(r,400));
  return { err, title: document.querySelector('#sheet-title')?.textContent, head: (document.querySelector('#sheet-body')||{}).innerHTML?.slice(0,160) };
});
console.log(JSON.stringify(out));
console.log('ERRS ' + JSON.stringify(errs.slice(0,3)));
await b.close();
