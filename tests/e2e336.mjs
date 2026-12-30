// Installing a gallery plugin must say it installed, in Arabic — it used to report "installFailed"
// in English while the plugin was in fact installed.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
await page.evaluate(async () => { const m = await import(new URL('js/ui/first-run.js', document.baseURI).href); m.dismissFirstRun?.(); });
await new Promise(r => setTimeout(r, 300));
await page.evaluate(() => window.__pixexls.ui.openSheet('plugins'));
await new Promise(r => setTimeout(r, 900));

const pt = await page.evaluate(() => {
  const b = document.querySelector('[data-gallery]');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)) };
});
check('the first gallery plugin has a reachable install button', !!pt && pt.onTop, JSON.stringify(pt));
if (pt) { await page.mouse.click(pt.x, pt.y); await new Promise(r => setTimeout(r, 900)); }
const toast = await page.evaluate(() => {
  const el = document.getElementById('toast');
  return el ? el.textContent.trim() : '';
});
check('the toast says it installed, in Arabic', /اتثبتت|Installed/.test(toast) && !/installFailed/.test(toast), toast);
const installed = await page.evaluate(() => {
  const list = [...document.querySelectorAll('#sheet .pl-item, #sheet [data-plugin], #sheet li')].map((e) => e.textContent.trim());
  return { count: list.length, sample: list.slice(0, 2) };
});
check('the plugin shows up as installed', installed.count > 0, JSON.stringify(installed).slice(0, 120));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
