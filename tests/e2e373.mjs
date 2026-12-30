// Selection and layer drag go through the same pointer map as the brush, and the same window-level
// finish. Real touch: a rectangle selection must survive the finger lifting.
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
  s.newDocument({ name: 'sel test', width: 600, height: 600, background: '#ffffff' });
  s.setTool('select-rect');
  await new Promise((r) => setTimeout(r, 300));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});

await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 70, y: box.y - 50, id: 1 }] });
for (let i = 1; i <= 8; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 70 + i * 14, y: box.y - 50 + i * 10, id: 1 }] });
  await new Promise((r) => setTimeout(r, 25));
}
const midActive = await page.evaluate(() => !!window.__pixexls.store.selection.active);
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 500));
const sel = await page.evaluate(() => {
  const s = window.__pixexls.store.selection;
  const b = s.bounds || {};
  return { active: !!s.active, bounds: b, w: Math.round(b.w || 0), h: Math.round(b.h || 0), points: (s.points || []).length, tool: window.__pixexls.store.tool };
});
check('the selection exists while dragging', midActive);
check('the selection survives the finger lifting', sel.active && sel.w > 20 && sel.h > 20, JSON.stringify(sel));
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
