// Two strokes in a row, then undo. Ends: ink counted on #view. Checks the live-op bookkeeping (a
// stroke finished from the window must not leave a live op behind that kills the next stroke) and
// that undo removes exactly the last stroke.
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
const box = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.newDocument({ name: 'two strokes', width: 600, height: 600, background: '#ffffff' });
  s.setTool('brush');
  s.toolSettings.brush.color = '#ff0000';
  await new Promise((r) => setTimeout(r, 300));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
const stroke = async (dy, id) => {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 40, y: box.y + dy, id }] });
  for (let i = 1; i <= 6; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 40 + i * 12, y: box.y + dy + i, id }] });
    await new Promise((r) => setTimeout(r, 25));
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await new Promise((r) => setTimeout(r, 500));
};
const zero = await ink();
await stroke(-30, 1);
const one = await ink();
const liveAfterFirst = await page.evaluate(() => !!window.__pixexls.view.liveOp);
await stroke(40, 2);
const two = await ink();
check('the first stroke landed', one > zero + 500, `${zero} -> ${one}`);
check('no live op is left behind after a finished stroke', liveAfterFirst === false, `liveOp ${liveAfterFirst}`);
check('the second stroke lands too (the first is not thrown away)', two > one + 500, `${one} -> ${two}`);
await page.evaluate(() => window.__pixexls.store.undo());
await new Promise((r) => setTimeout(r, 600));
const undone = await ink();
check('undo removes the last stroke only', undone > zero + 500 && undone < two - 200, `${two} -> ${undone}`);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
