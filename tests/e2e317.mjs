// Project knowledge index (req. 247): one search over the edit history, knowledge versions, saved
// references, architecture decisions and prompt versions. A hit must name its source and open the
// panel that owns it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.store, { timeout: 30000 });

// Something to find: an edit with a name, and a knowledge version.
await page.evaluate(async () => {
  document.getElementById('first-run')?.remove();
  const s = window.__pixexls.store;
  s.addLayer('text', { text: 'عنوان', x: 60, y: 60 });
  s.commit('عنوان الصفحة');
  const kv = await import(new URL('js/engines/knowledge-versions.js', document.baseURI).href);
  kv.record(s, 'نسخة أولى من التوكنز');
});

const opened = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('knowledgeIndex');
  await new Promise((r) => setTimeout(r, 900));
  return { open: document.getElementById('sheet')?.hidden === false, state: document.querySelector('#ki-state')?.textContent || '' };
});
check('اللوحة بتفتح وبتقول محتوى الفهرس', opened.open && /\d+ عنصر/.test(opened.state), opened.state.slice(0, 120));

const kinds = await page.evaluate(() => document.querySelector('#ki-state')?.textContent || '');
check('الفهرس فيه أكتر من نوع واحد', /قرار تحرير: [1-9]/.test(kinds) && /قرار هندسي: 1[0-9]|قرار هندسي: [1-9]/.test(kinds), kinds.slice(0, 140));

// Search the edit label: the hit must be a decision and say so.
const hit = await page.evaluate(async () => {
  const i = document.querySelector('#ki-q');
  i.value = 'عنوان الصفحة';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const rows = [...document.querySelectorAll('[data-ki-hit]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return rows;
});
check('البحث بيلاقي قرار التحرير بالاسم', hit.length > 0 && /قرار تحرير/.test(hit[0]), (hit[0] || '').slice(0, 90));

// Search an architecture decision: it is in the index even with no edits made.
const adr = await page.evaluate(async () => {
  const i = document.querySelector('#ki-q');
  i.value = 'blob';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  return [...document.querySelectorAll('[data-ki-hit]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
});
check('البحث بيلاقي قرار هندسي من الـ١٢', adr.some((r) => /قرار هندسي/.test(r)), (adr[0] || '').slice(0, 90));

// "Open" goes to the panel that owns the hit.
const jumped = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('[data-ki-open]')].find((b) => b.dataset.kiOpen === 'adr');
  btn?.click();
  await new Promise((r) => setTimeout(r, 800));
  const body = document.querySelector('#sheet')?.innerText || '';
  return { title: document.querySelector('#sheet')?.querySelector('h3')?.textContent || '', hasAdr: /ADR-/.test(body) };
});
check('«افتح» بيودّي للوحة القرارات الهندسية', jumped.hasAdr === true, jumped.title.slice(0, 40));

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
