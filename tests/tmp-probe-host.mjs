import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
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
const probe = async (label) => console.log(label + ' ' + JSON.stringify(await p.evaluate(() => {
  const ui = window.__pixexls.shell.ui;
  const dom = document.querySelector('#sheet');
  return {
    sheetsInDom: document.querySelectorAll('#sheet').length,
    uiElsIsDom: ui.els.sheet === dom,
    uiElsConnected: ui.els.sheet?.isConnected,
    domHidden: dom?.hidden,
    barInDom: !!document.querySelector('#health-bar'),
    bodyKids: document.body.children.length,
    scrimHidden: document.querySelector('#scrim')?.hidden
  };
})));
await probe('BEFORE');
await p.reload({ waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,900));
console.log('AFTER-RELOAD-CARD ' + JSON.stringify(await p.evaluate(() => ({
  card: !!document.querySelector('#fr-card, .fr-card, #first-run'),
  cardVisible: (() => { const c = document.querySelector('#fr-card, .fr-card, #first-run'); return c ? !c.hidden && getComputedStyle(c).display !== 'none' : null; })(),
  overlay: [...document.body.children].map(e => e.id || e.className).slice(0,10)
}))));
const liveSeq = await p.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('export');
  await new Promise(r=>setTimeout(r,300));
  window.dispatchEvent(new ErrorEvent('error', { message: 'mid-panel', error: new Error('mid-panel') }));
  await new Promise(r=>setTimeout(r,300));
  const bar = document.querySelector('#health-bar');
  const sheet = document.querySelector('#sheet');
  return { barShown: !!bar && !bar.hidden, sheetStillThere: !!sheet && !sheet.hidden, bodyLen: (document.querySelector('#sheet-body')||{}).innerHTML?.length || 0 };
});
console.log('LIVE-SEQ-AFTER-RELOAD ' + JSON.stringify(liveSeq));
for (const k of kinds) {
  await p.evaluate(async (kind) => {
    try { await window.__pixexls.shell.ui.openSheet(kind); } catch (e) { window.__err = String(e && e.message || e); }
    await new Promise(r=>setTimeout(r,120));
    window.__pixexls.shell.ui.closeSheet?.();
  }, k);
}
await probe('AFTER-SWEEP');
console.log('lastErr ' + await p.evaluate(() => window.__err || 'none'));
const open = await p.evaluate(async () => {
  try { await window.__pixexls.shell.ui.openSheet('export'); } catch (e) { return { threw: String(e && e.message || e) }; }
  await new Promise(r=>setTimeout(r,300));
  return { domHidden: document.querySelector('#sheet')?.hidden, uiElsHidden: window.__pixexls.shell.ui.els.sheet.hidden, bodyLen: (document.querySelector('#sheet-body')||{}).innerHTML?.length };
});
console.log('REOPEN ' + JSON.stringify(open));
await b.close();
