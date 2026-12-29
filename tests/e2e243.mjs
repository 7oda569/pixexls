// First run (req. 341): one card on the very first visit, three steps that do what they say, and it
// never comes back once dismissed.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: '/tmp/px243' });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => localStorage.removeItem('pixexls.onboarded'));
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1400);

const card = await page.evaluate(() => {
  const el = document.querySelector('#first-run');
  const rect = el?.getBoundingClientRect();
  return {
    shown: !!el,
    steps: el ? el.querySelectorAll('.fr-steps li').length : 0,
    buttons: el ? el.querySelectorAll('.chip').length : 0,
    insideScreen: rect ? rect.width <= innerWidth + 1 && rect.height <= innerHeight + 1 : false,
    skip: !!el?.querySelector('#fr-skip')
  };
});
check('كارت أول تشغيل بيظهر على الموبايل', card.shown && card.insideScreen, JSON.stringify(card));
check('فيه ٣ خطوات وأزرار حقيقية وطريق خروج', card.steps === 3 && card.buttons >= 6 && card.skip, `${card.steps} خطوة · ${card.buttons} زرار`);

// Step 1 must really resize the document.
const sized = await page.evaluate(async () => {
  const el = document.querySelector('#first-run');
  el.querySelectorAll('[data-size]')[1].click(); // story
  await new Promise((r) => setTimeout(r, 500));
  return { w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, flag: localStorage.getItem('pixexls.onboarded') };
});
check('خطوة المقاس بتغيّر مقاس المستند فعلًا', sized.w === 1080 && sized.h === 1920, `${sized.w}×${sized.h}`);

// Dismiss, then reload: it must not come back.
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(300);
const gone = await page.evaluate(() => !document.querySelector('#first-run') && !!localStorage.getItem('pixexls.onboarded'));
check('«متشوفهاش تاني» بيقفلها ويسجلها', gone, '');
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1200);
const afterReload = await page.evaluate(() => !!document.querySelector('#first-run'));
check('الريلود مش بيرجّعها', afterReload === false, '');
check('المستند لسه بمقاس الخطوة اللي اختارها', await page.evaluate(() => window.__pixexls.store.doc.height) === 1920, '');

await page.screenshot({ path: '/tmp/e2e243-firstrun.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
