// Empty filter state and the tab strip (review, 29 Dec): an empty layer list under a filter must offer
// a way out, and there must be exactly one "+" button in the tab strip.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(700);

const tabs = await page.evaluate(() => ({
  addButtons: document.querySelectorAll('#doc-tab-add').length,
  visibleAdd: [...document.querySelectorAll('.doc-tab-add')].filter((b) => b.getBoundingClientRect().width > 0).length,
  strips: document.querySelectorAll('.doc-tabs').length
}));
check('زرار «+» واحد بس في شريط التبويبات', tabs.visibleAdd === 1, JSON.stringify(tabs));

const empty = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  store.newDocument({ name: 'فلتر', width: 600, height: 600, background: 'white' });
  const l = store.addLayer('shape', { name: 'شكل', shape: 'rect' });
  store.updateLayer(l.id, { x: 10, y: 10, w: 100, h: 100, fill: '#fff' }, { label: 's', coalesce: false });
  await shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 400));
  const smart = document.querySelector('#sheet-body [data-filter="smart"]');
  smart?.click();
  await new Promise((r) => setTimeout(r, 400));
  const btn = document.querySelector('#sheet-body #clear-filter');
  const text = document.querySelector('#sheet-body .layer-list')?.textContent?.trim() || '';
  return { smartThere: !!smart, hasClear: !!btn, text: text.slice(0, 60) };
});
check('فلتر Smart فاضي بيعرض طريق خروج', empty.smartThere && empty.hasClear, JSON.stringify(empty));

const cleared = await page.evaluate(async () => {
  document.querySelector('#sheet-body #clear-filter')?.click();
  await new Promise((r) => setTimeout(r, 400));
  return {
    filter: window.__pixexls.store.layersFilter,
    rows: document.querySelectorAll('#sheet-body .layer-item').length,
    clearGone: !document.querySelector('#sheet-body #clear-filter')
  };
});
check('الضغط بيرجّع كل الطبقات', cleared.filter?.kind === 'all' && cleared.rows >= 2 && cleared.clearGone, JSON.stringify(cleared));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.screenshot({ path: '/tmp/e2e263-filter.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
