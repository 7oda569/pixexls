// Smart search (req. 242/243): one search that finds layers in the open design, saved projects and
// commands, survives the Arabic definite article, and every row runs a real action.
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

const setup = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 180; cv.height = 180;
  const g = cv.getContext('2d'); g.fillStyle = '#4c6a8a'; g.fillRect(0, 0, 180, 180);
  store.addImageLayer(cv.toDataURL('image/png'), 180, 180, 'شعار الشركة');
  await new Promise((r) => setTimeout(r, 300));
  store.doc.name = 'بوستر المعرض';
  await store.save?.();
  return { layers: store.doc.layers.map((l) => l.name), projects: (await store.listProjects()).length };
});
check('فيه طبقة ومشروع للبحث فيهم', setup.layers.some((n) => n.includes('شعار')), JSON.stringify(setup));

const opened = await page.evaluate(async () => {
  const shell = window.__pixexls.shell;
  shell.openPalette();
  await new Promise((r) => setTimeout(r, 600));
  const list = document.querySelector('#cp-list');
  return { open: !!document.querySelector('.cp-scrim'), count: list ? list.querySelectorAll('.cp-item').length : 0 };
});
check('لوحة البحث بتفتح', opened.open && opened.count > 0, JSON.stringify(opened));

const layerSearch = await page.evaluate(async () => {
  const input = document.querySelector('#cp-input');
  input.value = 'الشعار';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const rows = [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  return rows;
});
check('البحث بالعربي بيلاقي الطبقة (بالـ«ال»)', layerSearch.some((r) => r.includes('شعار')), layerSearch.slice(0, 3).join(' | '));

const runLayer = await page.evaluate(async () => {
  const row = [...document.querySelectorAll('.cp-item')].find((b) => b.textContent.includes('شعار'));
  row?.click();
  await new Promise((r) => setTimeout(r, 400));
  const active = window.__pixexls.store.active;
  return { closed: !document.querySelector('.cp-scrim'), active: active?.name || '' };
});
check('الاختيار بيفتح الطبقة فعلًا', runLayer.closed && runLayer.active.includes('شعار'), JSON.stringify(runLayer));

const projectSearch = await page.evaluate(async () => {
  const shell = window.__pixexls.shell;
  shell.openPalette();
  await new Promise((r) => setTimeout(r, 900));
  const input = document.querySelector('#cp-input');
  input.value = 'بوستر';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
});
check('البحث بيلاقي المشاريع المحفوظة', projectSearch.some((r) => r.includes('بوستر')), projectSearch.slice(0, 3).join(' | '));

const cmdSearch = await page.evaluate(async () => {
  const input = document.querySelector('#cp-input');
  input.value = 'فرشاة';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const rows = [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  document.querySelector('#cp-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return rows;
});
check('والأوامر كمان في نفس البحث', cmdSearch.some((r) => r.includes('فرشاة')), cmdSearch.slice(0, 3).join(' | '));

// The bar holds a trigger, not a second field: one search box on screen, one place to type.
const fromBox = await page.evaluate(async () => {
  const fields = [...document.querySelectorAll('.menubar-search input')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  });
  const trigger = document.querySelector('#cmd-search');
  trigger.click();
  await new Promise((r) => setTimeout(r, 600));
  const input = document.querySelector('#cp-input');
  input.value = 'طبقات';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const rows = [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  const typed = input?.value || '';
  document.querySelector('#cp-input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return { typed, rows, triggerTag: trigger.tagName, fieldsBefore: fields.length };
});
check('مربع البحث في الشريط بيفتح نفس اللوحة بالكلمة', fromBox.typed === 'طبقات' && fromBox.rows.length > 0, JSON.stringify(fromBox).slice(0, 120));
check('وفي الشريط مفيش خانة بحث تانية (اللوحة هي الخانة)', fromBox.triggerTag === 'BUTTON' && fromBox.fieldsBefore === 0, `${fromBox.triggerTag} · ${fromBox.fieldsBefore}`);
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 500));
  const input = document.querySelector('#cp-input');
  input.value = 'شعار';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(400);
await page.screenshot({ path: '/tmp/e2e276-search.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
