import puppeteer from 'puppeteer-core';
const BASE = 'https://7oda569.github.io/pixexls';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
for (const [w, h, label] of [[390, 844, 'phone'], [1280, 900, 'desktop']]) {
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  const errs = [], warns = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); if (m.type() === 'warning') warns.push(m.text().slice(0, 120)); });
  await p.setViewport({ width: w, height: h, deviceScaleFactor: w < 500 ? 2 : 1, isMobile: w < 500, hasTouch: w < 500 });
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await p.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
  await p.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 3200));
  const info = await p.evaluate(async () => {
    const s = window.__pixexls?.store;
    let version = null;
    try { const m = await import(new URL('js/core/status.js', document.baseURI).href); version = m.VERSION; } catch {}
    // open the about sheet and read the version the user sees
    let shown = null;
    try {
      window.__pixexls.ui.openSheet('about');
      await new Promise(r => setTimeout(r, 700));
      const body = document.querySelector('#sheet-body') || document.querySelector('.sheet-body');
      shown = body ? (body.textContent.match(/\d+\.\d+\.\d+/) || [null])[0] : null;
      document.querySelector('#sheet-close')?.click();
    } catch (e) { shown = 'error:' + e.message; }
    return { version, shown, docOk: !!(s && s.doc), layers: s ? s.doc.layers.length : null, w: s ? s.doc.width : null };
  });
  console.log(label, JSON.stringify({ ...info, errors: errs.slice(0, 4), errorCount: errs.length, warnCount: warns.length }));
  await p.screenshot({ path: `/downloads/verify-${label}.png` });
  await p.close();
}
await b.close();
