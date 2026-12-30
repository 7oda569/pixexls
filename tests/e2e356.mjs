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

// An uncaught error goes through the app's own boundary — the same path a real crash takes. (Importing
// the module by URL would measure a source file the CDN may serve stale, not what the app runs.)
await page.evaluate(() => { setTimeout(() => { throw new Error('e2e356-crash-marker'); }, 10); });
await new Promise(r => setTimeout(r, 1200));
const stored = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('pixexls.errors.v1') || '[]'); } catch { return []; }
});
check('the error is written to the device', stored.length > 0, JSON.stringify(stored.slice(-1)));
check('it carries a version', stored.some((e) => /^\d+\.\d+\.\d+$/.test(e.version || '')), JSON.stringify(stored.slice(-1)));

// after a reload the list is still there
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const afterReload = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('pixexls.errors.v1') || '[]'); } catch { return []; }
});
check('it survives a reload', afterReload.length === stored.length && afterReload.length > 0, `${stored.length} → ${afterReload.length}`);

// the panel the person uses must name the same version the app shows, and list the stored errors
const report = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('about');
  await new Promise((r) => setTimeout(r, 800));
  const aboutBody = document.querySelector('#sheet-body') || document.querySelector('.sheet-body');
  const about = aboutBody ? (aboutBody.textContent.match(/\d+\.\d+\.\d+/) || [null])[0] : null;
  document.querySelector('#sheet-close')?.click();
  window.__pixexls.ui.openSheet('issue');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('#sheet-body') || document.querySelector('.sheet-body');
  const text = body ? body.textContent : '';
  const version = (text.match(/\d+\.\d+\.\d+/) || [null])[0];
  document.querySelector('#sheet-close')?.click();
  const stored = JSON.parse(localStorage.getItem('pixexls.errors.v1') || '[]');
  return { version, about, errors: stored.map((e) => (e.version || '?') + ' ' + e.message), panelMentionsErrors: /خطأ|error/i.test(text) };
});
check('the issue panel names the running version', /^\d+\.\d+\.\d+$/.test(report.version || ''), report.version);
check('it is the same version «عن البرنامج» shows', report.version === report.about, `${report.version} vs ${report.about}`);
check('the stored errors carry that same version', report.errors.every((e) => e.startsWith(report.version)), JSON.stringify(report.errors.slice(-2)));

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
