// When the person reports a problem, the app must be able to say what actually happened — including
// after a reload. The error list is written to the device with the version that produced it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); localStorage.removeItem('pixexls.errors.v1'); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));

// an error the app has to catch, through the app's own reporting path
await page.evaluate(async () => {
  const m = await import(new URL('js/engines/app-health.js', document.baseURI).href);
  m.reportError(new Error('e2e356-crash-marker'));
});
await new Promise(r => setTimeout(r, 900));
const stored = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('pixexls.errors.v1') || '[]'); } catch { return []; }
});
check('the error is written to the device', stored.some((e) => /e2e356-crash-marker/.test(e.message || '')), JSON.stringify(stored.slice(-2)));
check('it carries the version that produced it', stored.some((e) => e.version && /^\d+\.\d+\.\d+$/.test(e.version)), JSON.stringify(stored.slice(-1)));

// after a reload the list is still there
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const afterReload = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('pixexls.errors.v1') || '[]'); } catch { return []; }
});
check('it survives a reload', afterReload.some((e) => /e2e356-crash-marker/.test(e.message || '')), String(afterReload.length));

// and the report the person copies contains it
const report = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/issue-report.js', document.baseURI).href);
  const ctx = m.collectContext(window.__pixexls.store, { panel: 'e2e' });
  return { version: ctx.version, errors: ctx.errors || [] };
});
check('the report names the running version', /^\d+\.\d+\.\d+$/.test(report.version || ''), report.version);
check('the report lists the stored errors', report.errors.some((e) => /e2e356-crash-marker/.test(e)), JSON.stringify(report.errors.slice(-2)));

// the help panel offers the copy button
const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('issue');
  await new Promise((r) => setTimeout(r, 900));
  const copy = document.getElementById('ir-copy');
  if (copy) copy.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 400));
  const dl = document.getElementById('ir-download');
  const r = copy ? copy.getBoundingClientRect() : null;
  const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  return { copy: !!copy, download: !!dl, onTop: !!(copy && hit && (hit === copy || copy.contains(hit))) };
});
check('the issue panel has a copy button, reachable', ui.copy && ui.onTop, JSON.stringify(ui));
check('the issue panel can also download the report', ui.download === true, JSON.stringify(ui));

const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
