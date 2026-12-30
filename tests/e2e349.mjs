// The first-run card must not stand between the user and the canvas: picking a size puts it away, and
// the thing under the middle of the canvas is the canvas itself.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.removeItem('pixexls.onboarded'); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));

const card = await page.evaluate(() => !!document.getElementById('first-run'));
check('the first-run card is there on a fresh start', card === true, String(card));

// what sits under the middle of the canvas while the card is up
const before = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const r = cv.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { tag: el ? el.id || el.className : null, isCanvas: el === cv };
});

// pick a size with a real click
const box = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#first-run [data-size]')].find((x) => /1080×1080/.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('the size button is there', !!box);
if (box) { await page.mouse.click(box.x, box.y); await new Promise(r => setTimeout(r, 900)); }

const after = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const r = cv.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    card: !!document.getElementById('first-run'),
    size: [window.__pixexls.store.doc.width, window.__pixexls.store.doc.height],
    onTop: el ? (el.id || el.tagName) : null,
    isCanvas: el === cv
  };
});
check('picking a size puts the card away', after.card === false, JSON.stringify(after));
check('the document took the size', after.size[0] === 1080 && after.size[1] === 1080, JSON.stringify(after.size));
check('the middle of the canvas is the canvas, not an overlay', after.isCanvas === true, JSON.stringify(after));

// The migration note is a one-liner, not a gate: it must go away by itself, without «تمام».
await page.evaluate(() => { try { localStorage.setItem('pixexls.dataVersion', '1'); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2600));
const banner = await page.evaluate(() => !!document.getElementById('migration-banner'));
check('the migration note shows when saved data moves version', banner === true, String(banner));
await new Promise(r => setTimeout(r, 7000));
const gone = await page.evaluate(() => !!document.getElementById('migration-banner'));
check('the note goes away on its own, no button needed', gone === false, String(gone));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
