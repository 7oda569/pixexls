import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE;
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0,120)));
p.on('requestfailed', r => errs.push('REQFAIL ' + r.url().slice(-40)));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await p.evaluate(() => document.querySelector('#fr-skip')?.click());
await new Promise(r=>setTimeout(r,900));
const kinds = await p.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise(r=>setTimeout(r,400));
  return [...document.querySelectorAll('[data-open-sheet]')].map(x=>x.dataset.openSheet);
});
for (const k of kinds) {
  await p.evaluate(async (kind) => { try { await window.__pixexls.shell.ui.openSheet(kind); } catch {} await new Promise(r=>setTimeout(r,260)); window.__pixexls.shell.ui.closeSheet?.(); }, k);
  await new Promise(r=>setTimeout(r,40));
}
await p.reload({ waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,900));
const out = await p.evaluate(async () => {
  const diag = () => { const ui = window.__pixexls.shell.ui; const dom = document.querySelector('#sheet'); return { sameEl: ui.els.sheet === dom, connected: ui.els.sheet?.isConnected, domHidden: dom?.hidden, sheetsInDom: document.querySelectorAll('#sheet').length }; };
  const before = diag();
  let threw = null;
  try { await window.__pixexls.shell.ui.openSheet('export'); } catch (e) { threw = String(e && e.message || e); }
  await new Promise(r=>setTimeout(r,300));
  const afterOpen = diag();
  const bodyLen = (document.querySelector('#sheet-body')||{}).innerHTML?.length || 0;
  window.dispatchEvent(new ErrorEvent('error', { message: 'mid-panel', error: new Error('mid-panel') }));
  await new Promise(r=>setTimeout(r,300));
  const bar = document.querySelector('#health-bar');
  return { before, threw, afterOpen, bodyLen, barShown: !!bar && !bar.hidden, healthFlag: !!window.__pixexlsHealth, version: window.__pixexls?.version || null };
});
console.log(JSON.stringify(out));
console.log('ERRS ' + JSON.stringify(errs.slice(0,6)));
await b.close();
