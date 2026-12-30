import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2200));
const out = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  // wipe every layer so the canvas is genuinely empty
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('wipe');
  const res = {};
  for (const f of ['png', 'jpg', 'pdf', 'svg', 'psd']) {
    try { const name = await s.exportTo(f, 0.9, { scale: 1 }); res[f] = { ok: true, name }; }
    catch (e) { res[f] = { ok: false, reason: e && (e.reason || e.message) }; }
  }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
