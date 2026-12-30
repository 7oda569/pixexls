import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
await p.goto('https://7oda569.github.io/pixexls/', { waitUntil: 'load' });
await p.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 3000));
const out = await p.evaluate(async () => {
  const res = {};
  try { const m = await import(new URL('js/core/status.js', document.baseURI).href); res.directImport = m.VERSION; } catch (e) { res.directImport = 'err ' + e.message; }
  try {
    const ir = await import(new URL('js/engines/issue-report.js', document.baseURI).href);
    const ctx = ir.collectContext(window.__pixexls.store, {});
    res.reportVersion = ctx.version;
  } catch (e) { res.reportVersion = 'err ' + e.message; }
  try {
    window.__pixexls.ui.openSheet('about');
    await new Promise(r => setTimeout(r, 800));
    const body = document.querySelector('#sheet-body') || document.querySelector('.sheet-body');
    res.about = body ? (body.textContent.match(/\d+\.\d+\.\d+/) || [null])[0] : null;
  } catch (e) { res.about = 'err'; }
  res.sw = (await navigator.serviceWorker.getRegistrations()).map(r => r.active && r.active.scriptURL);
  try { res.caches = await caches.keys(); } catch { res.caches = null; }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
