// Charts (req. 67): paste numbers, preview, add as a layer that keeps its data, and reopen it later.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(700);

const opened = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('chart');
  await new Promise((r) => setTimeout(r, 700));
  const body = document.querySelector('.sheet-body');
  return {
    types: body.querySelectorAll('[data-type]').length,
    preview: (body.querySelector('#ch-img')?.src || '').slice(0, 22),
    count: body.querySelector('#ch-count')?.textContent?.trim() || ''
  };
});
check('لوحة الرسوم بتفتح وفيها ٤ أشكال', opened.types === 4, String(opened.types));
check('وفيها معاينة مرسومة فعلًا', opened.preview.startsWith('data:image/'), opened.preview);
check('وبتقول عدد الصفوف والمقاس', /\d+/.test(opened.count), opened.count);

const added = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.length;
  const data = document.querySelector('#ch-data');
  data.value = 'يناير, 12\nفبراير, 19\nمارس, 8';
  document.querySelector('#ch-title').value = 'مبيعات الربع';
  document.querySelector('[data-type="pie"]').click();
  document.querySelector('#ch-add').click();
  await new Promise((r) => setTimeout(r, 900));
  const layer = store.active;
  const op = (layer?.ops || []).find((o) => o.type === 'image');
  return {
    added: store.doc.layers.length - before,
    name: layer?.name || '',
    chart: layer?.chart || null,
    src: (op?.src || '').slice(0, 22),
    w: layer?.w, h: layer?.h
  };
});
check('الرسم اتضاف كطبقة', added.added === 1 && added.src.startsWith('data:image/'), JSON.stringify({ a: added.added, n: added.name }));
check('والبيانات اتحفظت مع الطبقة', added.chart && added.chart.rows.length === 3 && added.chart.type === 'pie', JSON.stringify(added.chart && { t: added.chart.type, r: added.chart.rows.length }));
check('والعنوان اتحفظ', added.chart?.title === 'مبيعات الربع', added.chart?.title || '');

const reopened = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('chart');
  await new Promise((r) => setTimeout(r, 800));
  const data = document.querySelector('#ch-data')?.value || '';
  const title = document.querySelector('#ch-title')?.value || '';
  const activeType = document.querySelector('[data-type].on')?.dataset.type || '';
  return { data, title, activeType };
});
check('لوحة الرسم بترجع بنفس الأرقام لما تفتحها تاني', /يناير/.test(reopened.data) && reopened.title === 'مبيعات الربع', JSON.stringify(reopened).slice(0, 120));
check('وبنفس الشكل المختار', reopened.activeType === 'pie', reopened.activeType);

const table = await page.evaluate(async () => {
  const { parseRows, renderChart } = await import(new URL('js/engines/chart-engine.js', location.href).href);
  const rows = parseRows('أ, 5\nب, 7\nج, 3');
  const cv = renderChart({ type: 'table', rows, width: 600, height: 400 });
  const px = cv.getContext('2d').getImageData(5, 5, 1, 1).data;
  const bar = renderChart({ type: 'bar', rows, width: 600, height: 400 });
  return { rows: rows.length, tableOk: cv.width === 600 && px[3] === 255, barOk: bar.width === 600 };
});
check('الجدول بيرسم على نفس المقاس', table.tableOk && table.barOk, JSON.stringify(table));
check('والتحليل بيفهم الفواصل العربية', table.rows === 3, String(table.rows));

const empty = await page.evaluate(async () => {
  document.querySelector('#ch-data').value = 'مفيش أرقام هنا';
  document.querySelector('#ch-preview').click();
  await new Promise((r) => setTimeout(r, 300));
  return document.querySelector('#ch-state')?.textContent?.trim() || '';
});
check('بيانات غلط = رسالة واضحة', /مفيش أرقام/.test(empty), empty.slice(0, 60));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  document.querySelector('#ch-data').value = 'يناير, 12\nفبراير, 19\nمارس, 8\nأبريل, 15';
  document.querySelector('[data-type="bar"]').click();
  document.querySelector('#ch-preview').click();
});
await wait(600);
await page.screenshot({ path: '/tmp/e2e279-chart.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
