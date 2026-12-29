// Update notice (req. 407): when a new service worker is waiting, the app says so and the button
// actually switches to it. Uses a real registration against the local server, not a stub.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const original = fs.readFileSync('sw.js', 'utf8');
const bump = (v) => original.replace(/pixexls-[\d.]+/, `pixexls-${v}`);

let browser;
try {
  browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: '/tmp/px245' });
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.setViewport({ width: 1280, height: 880 });

  // First visit: the worker registers and takes control.
  await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
  const first = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await navigator.serviceWorker.ready;
    return { registered: !!reg, controlled: !!navigator.serviceWorker.controller };
  });
  check('service worker اتسجل وتحكم في الصفحة', first.registered && first.controlled, JSON.stringify(first));

  // Publish a new worker, then load the page again: it installs and waits.
  fs.writeFileSync('sw.js', bump('9.9.9'));
  await page.reload({ waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });

  let pill = null;
  for (let i = 0; i < 25; i++) {
    pill = await page.evaluate(() => {
      const el = document.querySelector('#health-bar');
      return el && !el.hidden && el.dataset.kind === 'update'
        ? { text: el.querySelector('.hb-text')?.textContent || '', action: el.querySelector('#hb-action')?.textContent || '' }
        : null;
    });
    if (pill) break;
    await wait(600);
  }
  check('نسخة جديدة بتعلن عن نفسها', !!pill && /نسخة جديدة/.test(pill.text), pill ? pill.text : 'البيّان مظهرش في ١٥ ثانية');
  check('وفيها زرار تحديث', !!pill && /حدّث/.test(pill.action || ''), pill?.action || '');

  // Press it: the waiting worker takes over and the page comes back on the new version.
  if (pill) {
    await page.evaluate(() => document.querySelector('#hb-action').click());
    await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 25000 }).catch(() => {});
    await wait(2500);
    const after = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const cacheNames = typeof caches !== 'undefined' ? await caches.keys() : [];
      return { waiting: !!reg?.waiting, caches: cacheNames, alive: !!window.__pixexls?.shell };
    });
    check('بعد التحديث مفيش worker مستني والتطبيق شغال', after.alive && !after.waiting, JSON.stringify(after));
  }
} catch (err) {
  check('الاختبار كمل من غير كسر', false, String(err && err.message || err).slice(0, 140));
} finally {
  fs.writeFileSync('sw.js', original);
  if (browser) await browser.close();
}
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
