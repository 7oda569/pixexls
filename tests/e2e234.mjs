// Offline indicator + network recovery (req. 346/347): the app says it is offline, keeps saving
// locally, and picks the work back up when the connection returns.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

const before = await page.evaluate(() => ({ pill: document.querySelector('#net-pill')?.hidden, online: navigator.onLine }));
check('قبل أي حاجة البيّان مخفي والتطبيق أونلاين', before.pill === true && before.online === true, JSON.stringify(before));

// Go offline: the browser event is what a phone does when it loses signal.
await page.evaluate(() => { window.dispatchEvent(new Event('offline')); });
await wait(600);
const off = await page.evaluate(() => {
  const el = document.querySelector('#net-pill');
  return { hidden: el?.hidden, text: el?.textContent || '' };
});
check('أوفلاين: بيّان واضح بيقول الشغل محفوظ على الجهاز', off.hidden === false && /أوفلاين/.test(off.text), off.text);

// Work must keep saving locally while offline.
const saved = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const l = store.addLayer('shape', { name: 'offline-shape', shape: 'rect' });
  store.updateLayer(l.id, { x: 40, y: 40, w: 200, h: 120, fill: '#e2603a' }, { label: 'offline', coalesce: false });
  await new Promise((r) => setTimeout(r, 700));
  const state = document.querySelector('#save-state')?.textContent?.trim() || document.querySelector('[data-save-state]')?.textContent?.trim() || '';
  return { layers: store.doc.layers.length, state };
});
check('الشغل بيتحفظ وهو أوفلاين (طبقة اتضافت)', saved.layers > 0, `طبقات: ${saved.layers} · الحالة: ${saved.state || '—'}`);

// A retry registered while offline must run once the network is back.
await page.evaluate(async () => {
  const net = await import(new URL('js/engines/net-state.js', document.baseURI).href);
  window.__retried = false;
  net.retryOnReconnect('e2e-retry', async () => { window.__retried = true; });
});
const pending = await page.evaluate(async () => {
  const net = await import(new URL('js/engines/net-state.js', document.baseURI).href);
  return net.pendingRetries();
});
check('فيه عملية مسجّلة للاستكمال لما الشبكة ترجع', pending.includes('e2e-retry'), JSON.stringify(pending));

await page.evaluate(() => { window.dispatchEvent(new Event('online')); });
await wait(900);
const back = await page.evaluate(() => {
  const el = document.querySelector('#net-pill');
  return { text: el?.textContent || '', hidden: el?.hidden, retried: window.__retried };
});
check('رجوع الشبكة بيعمل استكمال تلقائي', back.retried === true, JSON.stringify(back));
check('وبيقول للمستخدم إن الشبكة رجعت', /رجعت الشبكة|Back online/.test(back.text), back.text);
await wait(2600);
const cleared = await page.evaluate(() => document.querySelector('#net-pill')?.hidden);
check('البيّان بيختفي بعد شوية', cleared === true, String(cleared));

await page.screenshot({ path: '/tmp/e2e234-net.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
