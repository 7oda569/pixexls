// Item 346 — the offline indicator. The browser is really taken offline and brought back; the check
// reads the pill that is actually on screen (display, rect, text), not a state variable.
// The panel case is the bug this test was written for: the pill used to vanish the moment a panel
// opened, which is exactly when someone is working and needs to know the connection is gone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

const pill = () => page.evaluate(() => {
  const el = document.getElementById('net-pill');
  if (!el) return { present: false };
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return {
    present: true,
    hiddenAttr: el.hidden,
    display: cs.display,
    onScreen: cs.display !== 'none' && !el.hidden && r.width > 40 && r.height > 8 && r.top >= 0 && r.top < window.innerHeight,
    text: (el.textContent || '').trim(),
  };
});

// 1. Online at boot: nothing to say, so nothing on screen.
const p1 = await pill();
check('the offline pill exists in the page', p1.present === true, p1.present ? 'found #net-pill' : 'no #net-pill');
check('online at boot: the pill is off screen', p1.onScreen === false, `display=${p1.display} hidden=${p1.hiddenAttr}`);

// 2. Really offline.
await page.setOfflineMode(true);
await page.evaluate(() => window.dispatchEvent(new Event('offline')));
await sleep(400);
const p2 = await pill();
check('offline: the pill is on screen', p2.onScreen === true, `"${p2.text}" at display=${p2.display}`);
check('offline: it says the work is kept on the device', /أوفلاين/.test(p2.text) && /الجهاز/.test(p2.text), p2.text);

// 3. Offline + a panel open (the real regression): open a panel through the UI, by a real tap.
const opened = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('[data-sheet]')].find((b) => b.getBoundingClientRect().width > 0);
  if (btn) { btn.click(); await new Promise((r) => setTimeout(r, 500)); return btn.dataset.sheet; }
  const menu = document.getElementById('btn-menu');
  if (menu) {
    menu.click();
    await new Promise((r) => setTimeout(r, 400));
    const item = [...document.querySelectorAll('[data-sheet]')].find((b) => b.getBoundingClientRect().width > 0);
    if (item) { item.click(); await new Promise((r) => setTimeout(r, 500)); return item.dataset.sheet; }
  }
  return null;
});
const sheetOpen = await page.evaluate(() => document.body.classList.contains('sheet-open'));
check('a panel is open (opened by a real tap)', sheetOpen === true, opened ? `panel: ${opened}` : 'no [data-sheet] button found');
const p3 = await pill();
check('offline with a panel open: the pill stays on screen', p3.onScreen === true, `display=${p3.display} text="${p3.text}"`);
check('the pill does not cover the panel', await page.evaluate(() => {
  const el = document.getElementById('net-pill');
  const sheet = document.getElementById('sheet');
  if (!el || !sheet || sheet.hidden) return false;
  const a = el.getBoundingClientRect(), b = sheet.getBoundingClientRect();
  return a.bottom <= b.top + 2;
}) === true, 'pill bottom above the panel top');

// 4. Back online: one short line, then it gets out of the way.
await page.setOfflineMode(false);
await page.evaluate(() => window.dispatchEvent(new Event('online')));
await sleep(600);
const p4 = await pill();
check('back online: it says so', /رجعت الشبكة/.test(p4.text), p4.text);
await sleep(3000);
const p5 = await pill();
check('and then it leaves the screen', p5.onScreen === false, `display=${p5.display} hidden=${p5.hiddenAttr}`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
