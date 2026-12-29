import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
p.on('pageerror', e => console.log('PAGEERR:', String(e&&e.message||e).slice(0,120)));
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(async () => {
  const out = {};
  out.healthFlag = !!window.__pixexlsHealth;
  await window.__pixexls.shell.ui.openSheet('export');
  await new Promise(r=>setTimeout(r,300));
  out.afterOpen = { hidden: document.querySelector('#sheet')?.hidden, title: document.querySelector('#sheet-title')?.textContent };
  window.dispatchEvent(new ErrorEvent('error', { message: 'probe', error: new Error('probe') }));
  await new Promise(r=>setTimeout(r,300));
  out.afterError = { bar: !!document.querySelector('#health-bar'), barHidden: document.querySelector('#health-bar')?.hidden, sheetHidden: document.querySelector('#sheet')?.hidden };
  return out;
}), null, 1));
await b.close();
