// The stroke must survive a reload: autosave writes the document, the app restores it, and the pixels
// are still there. Ends: ink counted on #view after a full page reload with the saved document.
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
const ink = () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let red = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++;
  return red;
});
const size = Number(process.env.SIZE || 600);
const box = await page.evaluate(async (s) => {
  const st = window.__pixexls.store;
  st.newDocument({ name: 'persist ' + s, width: s, height: s, background: '#ffffff' });
  st.setTool('brush');
  st.toolSettings.brush.color = '#ff0000';
  st.toolSettings.brush.size = 26;
  await new Promise((r) => setTimeout(r, 400));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}, size);
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 40, y: box.y, id: 1 }] });
for (let i = 1; i <= 7; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 40 + i * 11, y: box.y + i, id: 1 }] });
  await new Promise((r) => setTimeout(r, 25));
}
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 800));
const drawn = await ink();
check(`the stroke is on screen before saving (${size}px)`, drawn > 500, `red ${drawn}`);
// Force the autosave to flush, then reload the page like a person closing and reopening it.
await page.evaluate(async () => { try { await window.__pixexls.store.autosave.flush?.(); } catch {} });
await new Promise((r) => setTimeout(r, 800));
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3500));
const afterReload = await ink();
const docInfo = await page.evaluate(() => {
  const s = window.__pixexls.store;
  return { w: s.doc?.width, h: s.doc?.height, name: s.doc?.name, layers: s.doc?.layers?.map((l) => l.type).join(',') };
});
check('the document came back at the same size', docInfo.w === size && docInfo.h === size, JSON.stringify(docInfo));
check('the stroke is still there after a reload', afterReload > 500, `red ${afterReload} (drawn ${drawn})`);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
