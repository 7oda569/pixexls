// User guide (req. 389): the panel must open, list real topics, search in Arabic, filter by section,
// and its action buttons must open real panels — no dead ends.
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
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

await page.evaluate(() => window.__pixexls.shell.ui.openSheet('guide'));
await wait(400);
const opened = await page.evaluate(() => ({
  title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
  topics: document.querySelectorAll('#guide-list .guide-topic').length,
  sections: document.querySelectorAll('#guide-sections [data-section]').length,
  count: document.querySelector('#guide-count')?.textContent?.trim() || '',
  withButtons: document.querySelectorAll('#guide-list [data-open], #guide-list [data-tool]').length
}));
check('اللوحة فتحت وفيها مواضيع وأقسام', ['دليل','توثيق'].some((w) => opened.title.includes(w)) && opened.topics >= 15 && opened.sections >= 8, JSON.stringify(opened));
check('فيها أزرار بتوصل لحاجة حقيقية', opened.withButtons >= 5, `${opened.withButtons} زرار`);

const searched = await page.evaluate(async () => {
  const q = document.querySelector('#guide-q');
  q.value = 'فرشاة';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  const found = [...document.querySelectorAll('#guide-list .guide-topic h4')].map((h) => h.textContent);
  const count = document.querySelector('#guide-count')?.textContent;
  q.value = 'zzz-not-a-thing';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  const empty = document.querySelector('#guide-list')?.textContent?.trim();
  q.value = '';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  const restored = document.querySelectorAll('#guide-list .guide-topic').length;
  return { found, count, empty, restored };
});
check('البحث بالعربي بيرجّع الموضوع الصح', searched.found.length >= 1 && searched.found.some((t) => t.includes('فرشاة')), JSON.stringify(searched.found));
check('البحث اللي مش لاقي حاجة بيقول كده', /مفيش موضوع/.test(searched.empty || ''), String(searched.empty).slice(0, 40));
check('تفريغ البحث بيرجّع كل حاجة', searched.restored >= 15, `${searched.restored} موضوع`);

const filtered = await page.evaluate(async () => {
  const chip = document.querySelector('#guide-sections [data-section="export"]');
  chip.click();
  await new Promise((r) => setTimeout(r, 150));
  return { n: document.querySelectorAll('#guide-list .guide-topic').length, all: [...document.querySelectorAll('#guide-list .guide-topic h4')].map((h) => h.textContent) };
});
check('فلتر القسم بيقلّل المواضيع', filtered.n >= 1 && filtered.n < 15, JSON.stringify(filtered.all));

const action = await page.evaluate(async () => {
  document.querySelector('#guide-sections [data-section="all"]').click();
  await new Promise((r) => setTimeout(r, 120));
  const btn = document.querySelector('#guide-list [data-open]');
  const target = btn.dataset.open;
  const before = document.querySelector('#sheet-title')?.textContent?.trim();
  btn.click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    const now = document.querySelector('#sheet-title')?.textContent?.trim();
    if (now && now !== before) return { target, before, title: now, open: !document.querySelector('#sheet')?.hidden };
  }
  return { target, before, title: document.querySelector('#sheet-title')?.textContent?.trim(), open: !document.querySelector('#sheet')?.hidden };
});
check('زرار «افتح اللوحة» بيفتح اللوحة فعلاً', action.open && action.title.length > 1, JSON.stringify(action));

const tool = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('guide');
  for (let i = 0; i < 40 && !document.querySelector('#guide-list [data-tool]'); i += 1) await new Promise((r) => setTimeout(r, 100));
  const b = document.querySelector('#guide-list [data-tool]');
  const id = b?.dataset.tool;
  b?.click();
  await new Promise((r) => setTimeout(r, 250));
  return { id, tool: window.__pixexls.store.tool };
});
check('زرار «اختار الأداة» بيغيّر الأداة', !!tool.id && tool.tool === tool.id, JSON.stringify(tool));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(async () => { window.__pixexls.shell.ui.openSheet('guide'); });
await wait(400);
await page.screenshot({ path: '/tmp/e2e248-guide.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
