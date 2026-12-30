// Item 180 — offline. After one online visit the whole app must open with the network cut, and the
// editor must still draw. Ends: from the offline reload's navigationStart to a stroke that lands.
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
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); } catch {} });
await page.reload({ waitUntil: 'load' });
// One full online visit, then one more reload so the newly installed worker is the one controlling the
// page (a service worker only takes over a page on a fresh navigation).
await new Promise((r) => setTimeout(r, 3500));
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3500));
const swReady = await page.evaluate(async () => {
  try { const reg = await navigator.serviceWorker.ready; return !!reg.active; } catch { return false; }
});
check('the service worker is active after the first visit', swReady);
// Installing 148 files takes a few seconds on a real network: wait for the count to settle instead of
// reading it the moment the page finishes loading.
const countEntries = () => page.evaluate(async () => {
  const keys = await caches.keys();
  let n = 0;
  for (const k of keys) n += (await (await caches.open(k)).keys()).length;
  return n;
});
for (let i = 0; i < 24; i++) {
  const n = await countEntries();
  if (n >= 100) break;
  await new Promise((r) => setTimeout(r, 1000));
}
const cached = await page.evaluate(async () => {
  const keys = await caches.keys();
  let n = 0;
  for (const k of keys) n += (await (await caches.open(k)).keys()).length;
  const version = (await import(new URL('js/core/status.js', location.href).href)).VERSION;
  return { keys, entries: n, version };
});
check('the cache belongs to the running release', cached.keys.includes('pixexls-' + cached.version), `cache ${cached.keys.join(',')} · app ${cached.version}`);
check('the cache holds the shell, the chunks and the fonts', cached.entries >= 100, `${cached.entries} entries`);

// Cut the network and reload.
await client.send('Network.enable');
await client.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
const t0 = Date.now();
let navOk = true;
try { await page.reload({ waitUntil: 'load', timeout: 30000 }); } catch { navOk = false; }
const bootMs = Date.now() - t0;
await new Promise((r) => setTimeout(r, 2500));
const state = await page.evaluate(() => ({
  screen: document.getElementById('app')?.dataset.screen || null,
  boot: !!document.getElementById('boot'),
  layers: window.__pixexls?.store?.doc?.layers?.length || 0,
  online: navigator.onLine
}));
check('the app loads with the network cut', navOk && state.screen === 'editor', JSON.stringify({ ...state, bootMs }));
check('the offline load is not stuck on the boot skeleton', state.boot === false, `boot ${state.boot}`);
check('navigator reports offline', state.online === false, `onLine ${state.online}`);

// It must still draw.
const box = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.newDocument({ name: 'offline', width: 600, height: 600, background: '#ffffff' });
  s.setTool('brush');
  s.toolSettings.brush.color = '#ff0000';
  await new Promise((r) => setTimeout(r, 300));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
const ink = () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let red = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++;
  return red;
});
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 30, y: box.y, id: 1 }] });
for (let i = 1; i <= 6; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 30 + i * 10, y: box.y + i, id: 1 }] });
  await new Promise((r) => setTimeout(r, 25));
}
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 700));
const drawn = await ink();
check('drawing works offline', drawn > 500, `red ${drawn}`);
// A panel that needs no network must open offline.
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 900));
const sheet = await page.evaluate(() => {
  const s = document.getElementById('sheet');
  return { open: !!s && !s.hidden && (s.getBoundingClientRect().height > 80), rows: document.querySelectorAll('#sheet button').length };
});
check('a panel opens offline', sheet.open && sheet.rows > 3, JSON.stringify(sheet));
await client.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
