// Painting on a shape layer adds a picture layer. Undo must take back BOTH the stroke and that layer —
// an empty layer left behind after undo is its own bug (it changes the document without the user asking).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const client = await page.target().createCDPSession();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));
const box = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.newDocument({ name: 'auto layer', width: 600, height: 600, background: '#ffffff' });
  const r = s.addLayer('shape');
  const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
  Object.assign(l, { x: 120, y: 120, w: 320, h: 220, fill: '#0ea5e9', shape: 'rect', rev: (l.rev || 0) + 1 });
  s.commit('shape');
  s.setTool('brush');
  s.toolSettings.brush.color = '#ff0000';
  await new Promise((r) => setTimeout(r, 400));
  const b = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), layers: s.doc.layers.length };
});
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 30, y: box.y, id: 1 }] });
for (let i = 1; i <= 6; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 30 + i * 9, y: box.y + i, id: 1 }] });
  await new Promise((r) => setTimeout(r, 25));
}
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 700));
const after = await page.evaluate(() => {
  const s = window.__pixexls.store;
  return { layers: s.doc.layers.length, types: s.doc.layers.map((l) => l.type).join(','), active: s.active?.type };
});
check('a picture layer was added for the stroke', after.layers === box.layers + 1, `${box.layers} -> ${after.layers} (${after.types})`);
await page.evaluate(() => window.__pixexls.store.undo());
await new Promise((r) => setTimeout(r, 700));
const undone = await page.evaluate(() => {
  const s = window.__pixexls.store;
  return { layers: s.doc.layers.length, types: s.doc.layers.map((l) => l.type).join(',') };
});
check('undo takes the added layer back too', undone.layers === box.layers, `${after.layers} -> ${undone.layers} (${undone.types})`);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
