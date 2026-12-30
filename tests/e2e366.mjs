// Item 19 — adding an element: a measured region is copied out of the design as its own layer, at the
// exact size and place it came from, and undo takes it back. Numbers come from the document.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (x, y, w, h, fill) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h, fill, shape: 'rect', rev: (l.rev || 0) + 1 });
  };
  mk(60, 60, 240, 160, '#e11d48');
  s.commit('setup');
  window.__pixexls.ui.openSheet('elements');
});
await new Promise(r => setTimeout(r, 1800));

const before = await page.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.length }));
check('one shape on the canvas', before.layers === 1, String(before.layers));

const pressed = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#el-list [data-element]')];
  const red = rows.find((r) => /e11d48/i.test(r.textContent));
  if (!red) return 'no red row';
  const btn = red.querySelector('[data-copy]');
  if (!btn) return 'no copy button';
  const r = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || (hit.id !== btn.id && !btn.contains(hit))) return 'blocked by ' + (hit ? hit.id || hit.className : 'nothing');
  hit.click();
  return 'ok';
});
check('the copy button is pressable by its own hit-test', pressed === 'ok', pressed);
await new Promise(r => setTimeout(r, 2500));

const after = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layers = s.doc.layers.map((l) => ({ id: l.id, name: l.name, x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h), type: l.type }));
  const copied = s.doc.layers[s.doc.layers.length - 1];
  // read the copied layer's own pixels
  const ex = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const one = ex.flatten({ ...s.doc, layers: [copied] }, { scale: 1, opaque: false });
  const d = one.getContext('2d').getImageData(0, 0, one.width, one.height).data;
  let red = 0, opaque = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 40) opaque++;
    if (Math.abs(d[i] - 225) < 30 && Math.abs(d[i + 1] - 29) < 30 && Math.abs(d[i + 2] - 72) < 30 && d[i + 3] > 40) red++;
  }
  return { layers, count: s.doc.layers.length, red, opaque, status: document.querySelector('#el-status')?.innerText.trim() || '' };
});
console.log('status:', after.status);
console.log('copied layer:', JSON.stringify(after.layers[after.layers.length - 1]));

check('a new layer was added', after.count === before.layers + 1, `${before.layers} → ${after.count}`);
const l = after.layers[after.layers.length - 1];
check('the copy keeps the element size', Math.abs(l.w - 240) <= 2 && Math.abs(l.h - 160) <= 2, JSON.stringify(l));
check('the copy keeps the element place', Math.abs(l.x - 60) <= 2 && Math.abs(l.y - 60) <= 2, JSON.stringify(l));
check('the copy holds the element pixels', after.red > 30000, String(after.red));
check('the copy is not the whole canvas', after.opaque < 240 * 160 * 1.1, `${after.opaque} of ${240 * 160}`);
check('the panel says what it copied', /اتنسخ|copied/.test(after.status), after.status);

const undone = await page.evaluate(() => { const s = window.__pixexls.store; s.undo(); s.bus.emit('doc:changed', s.doc); return s.doc.layers.length; });
check('undo removes the copied layer', undone === before.layers, `${after.count} → ${undone}`);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
