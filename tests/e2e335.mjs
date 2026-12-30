// An empty design exports, but the app must say the file is empty instead of reporting a plain
// success. And a design with content must not be called empty.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));

const empty = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('wipe');
  const out = {};
  for (const f of ['png', 'jpg', 'pdf', 'svg', 'psd']) {
    try { await s.exportTo(f, 0.9, { scale: 1 }); out[f] = s._lastExportBlank === true; }
    catch (e) { out[f] = `throw:${e && (e.reason || e.message)}`; }
  }
  return out;
});
check('an empty design is reported as empty for every format',
  ['png', 'jpg', 'pdf', 'svg', 'psd'].every((f) => empty[f] === true), JSON.stringify(empty));

const withContent = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 100; layer.y = 100; layer.w = 300; layer.h = 300;
  layer.fill = '#e11d48'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
  await s.exportTo('png', 0.9, { scale: 1 });
  return { blank: s._lastExportBlank === true };
});
check('a design with a shape is not called empty', withContent.blank === false, JSON.stringify(withContent));

const toastText = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.commit('wipe');
  await window.__pixexls.ui.exportAs('png', 0.9, { scale: 1 });
  await new Promise((r) => setTimeout(r, 300));
  const el = document.getElementById('toast');
  return el ? el.textContent.trim() : '';
});
check('the user is told the export came out empty', /فاضي|empty/i.test(toastText), toastText);
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
