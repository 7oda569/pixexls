import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.goto('http://127.0.0.1:8124/', { waitUntil: 'load' });
await p.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistrations?.() || []; await Promise.all(r.map(x => x.unregister())); if (window.caches) { const k = await caches.keys(); await Promise.all(k.map(y => caches.delete(y))); } });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));
const out = await p.evaluate(async () => {
  const ui = window.__pixexls.ui;
  await ui.openSheet('layers');
  await new Promise(r => setTimeout(r, 500));
  const el = ui.els.sheet;
  const byId = document.getElementById('sheet');
  return {
    elsSheetTag: el?.tagName, elsSheetId: el?.id, elsSheetClass: el?.className,
    same: el === byId,
    attrs: el ? { role: el.getAttribute('role'), modal: el.getAttribute('aria-modal'), label: el.getAttribute('aria-label') } : null,
    idAttrs: byId ? { role: byId.getAttribute('role'), modal: byId.getAttribute('aria-modal') } : null,
    active: document.activeElement?.id || document.activeElement?.tagName,
    currentSheet: ui.currentSheet?.kind || null,
  };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
