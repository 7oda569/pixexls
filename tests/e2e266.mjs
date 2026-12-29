// Documentation centre (req. 143): the panel carries both guides, switches between them, searches
// each one, and the developer guide points at real paths in this repository.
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

const opened = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('guide');
  await new Promise((r) => setTimeout(r, 500));
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    userTopics: document.querySelectorAll('#guide-list .guide-topic').length,
    audiences: document.querySelectorAll('#guide-audience [data-audience]').length,
    sections: document.querySelectorAll('#guide-sections [data-section]').length
  };
});
check('مركز التوثيق بيفتح بدليل المستخدم', opened.title.includes('توثيق') && opened.userTopics >= 15 && opened.audiences === 2, JSON.stringify(opened));

const dev = await page.evaluate(async () => {
  document.querySelector('#guide-audience [data-audience="dev"]').click();
  await new Promise((r) => setTimeout(r, 300));
  return {
    topics: [...document.querySelectorAll('#guide-list .guide-topic h4')].map((h) => h.textContent.trim()),
    sections: [...document.querySelectorAll('#guide-sections [data-section]')].map((b) => b.textContent.trim()),
    text: document.querySelector('#guide-list')?.textContent || ''
  };
});
check('دليل المطوّر فيه مواضيع وأقسام', dev.topics.length >= 5 && dev.sections.length >= 6, JSON.stringify({ topics: dev.topics, sections: dev.sections }));
check('وبيشاور على مسارات حقيقية في المشروع', ['js/core/', 'js/engines/', 'js/ui/', 'npm run build', 'tests/'].every((p) => dev.text.includes(p)), dev.topics.join(' | '));

const searched = await page.evaluate(async () => {
  const q = document.querySelector('#guide-q');
  q.value = 'الاختبارات';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  const found = [...document.querySelectorAll('#guide-list .guide-topic h4')].map((h) => h.textContent.trim());
  q.value = 'zzz-nope';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  const empty = (document.querySelector('#guide-list')?.textContent || '').trim();
  q.value = '';
  q.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  const restored = document.querySelectorAll('#guide-list .guide-topic').length;
  return { found, empty, restored };
});
check('البحث في دليل المطوّر بيلاقي الموضوع', searched.found.length >= 1 && searched.found.some((t) => t.includes('اختبار')), JSON.stringify(searched.found));
check('والبحث الفاضي بيقول كده', /مفيش موضوع/.test(searched.empty), searched.empty.slice(0, 40));
check('والتفريغ بيرجّع كل المواضيع', searched.restored >= 5, String(searched.restored));

const back = await page.evaluate(async () => {
  document.querySelector('#guide-audience [data-audience="user"]').click();
  await new Promise((r) => setTimeout(r, 300));
  return document.querySelectorAll('#guide-list .guide-topic').length;
});
check('الرجوع لدليل المستخدم شغال', back >= 15, String(back));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(async () => {
  document.querySelector('#guide-audience [data-audience="dev"]').click();
});
await wait(400);
await page.screenshot({ path: '/tmp/e2e266-doccenter.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
