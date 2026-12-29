// The export panel warns when a visible layer would ship under the platform's UI: it names the
// layers, and the warning clears as soon as they are out of the band.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile213-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

// a document with one layer in the top band and one in the safe middle
await page.evaluate(() => {
  const { store } = window.__pixexls;
  // a 9:16 frame, so the middle really is outside both bands
  store.newDocument({ name: 'ستوري', width: 1080, height: 1920, background: 'transparent' });
  store.addLayer('shape', { shape: 'rect', name: 'لوجو فوق', x: 100, y: 80, w: 300, h: 100 });
  store.addLayer('text', { name: 'عنوان', text: 'عنوان' });
  const t = store.doc.layers[store.doc.layers.length - 1];
  store.updateLayer(t.id, { x: 100, y: 800, w: 500, h: 150 }, { label: 'setup', coalesce: false });
  store.setSafeZone(null);
  window.__pixexls.ui.openSheet('export');
});
await wait(700);

const noZone = await page.evaluate(() => ({
  warn: !!document.querySelector('#ex-zone-warn'),
  ok: !!document.querySelector('#ex-zone-ok')
}));
check('من غير مناطق مفيش تحذير', noZone.warn === false && noZone.ok === false, JSON.stringify(noZone));

// turn the story zone on: the logo in the band has to be named
await page.evaluate(() => {
  window.__pixexls.store.setSafeZone({ id: 'story', name: 'ستوري ٩:١٦', top: 250, bottom: 340, side: 0 });
  window.__pixexls.ui.openSheet('export');
});
await wait(700);
const warned = await page.evaluate(() => {
  const el = document.querySelector('#ex-zone-warn');
  return { there: !!el, text: el?.textContent || '', ok: !!document.querySelector('#ex-zone-ok') };
});
check('التحذير بيظهر ويسمّي الطبقة', warned.there && /لوجو فوق/.test(warned.text) && !warned.ok, warned.text.slice(0, 80));
check('والتحذير بيقول العدد', /1 طبقة/.test(warned.text), warned.text.slice(0, 40));

// move the layer out of the band: the warning goes away
await page.evaluate(() => {
  const { store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.name === 'لوجو فوق');
  store.updateLayer(l.id, { y: 800 }, { label: 'move', coalesce: false });
  window.__pixexls.ui.openSheet('export');
});
await wait(700);
const cleared = await page.evaluate(() => ({
  warn: !!document.querySelector('#ex-zone-warn'),
  okText: document.querySelector('#ex-zone-ok')?.textContent || ''
}));
check('لما الطبقة تطلع من الشريط التحذير بيروح', cleared.warn === false && /مفيش طبقة/.test(cleared.okText), cleared.okText.slice(0, 60));

// a hidden layer in the band is not a warning
await page.evaluate(() => {
  const { store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.name === 'لوجو فوق');
  store.updateLayer(l.id, { y: 80, visible: false }, { label: 'hide', coalesce: false });
  window.__pixexls.ui.openSheet('export');
});
await wait(700);
const hidden = await page.evaluate(() => !!document.querySelector('#ex-zone-warn'));
check('الطبقة المخفية مش بتحذّر', hidden === false, String(hidden));

await page.screenshot({ path: '/downloads/export-zone-warn-213.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
