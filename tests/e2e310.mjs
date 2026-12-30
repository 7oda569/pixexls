// Documentation hub (req. 251 · 261 · 262 · 265 · 390): one panel over the product's own documents.
// The numbers must come from the files, the search must find real text, and a document that fails to
// load must say so instead of looking empty.
import puppeteer from 'puppeteer-core';
import { renameSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
// A check that cannot run here is printed as skipped, never counted as a pass: 6/6 must not read as if
// every check ran when two of them need a file to move on disk.
const skipped = [];
const skip = (n, why) => { skipped.push(n); console.log(`SKIP  ${n} — متخطى — ${why}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); });

// Open it the way a user does: Help menu, then the item.
const opened = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('button')].find((b) => /^مساعدة$/.test((b.textContent || '').trim()));
  if (!help) return 'no-help';
  help.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, [role="menuitem"]')].find((b) => /مركز المساعدة والتوثيق/.test(b.textContent || ''));
  if (!item) return 'no-item';
  item.click();
  await new Promise((r) => setTimeout(r, 500));
  return document.getElementById('sheet')?.hidden === false ? 'open' : 'closed';
});
check('اللوحة بتفتح من قائمة مساعدة', opened === 'open', opened);

await page.waitForFunction(() => /مستند/.test(document.querySelector('#dh-state')?.textContent || '') && !/بيحمّل/.test(document.querySelector('#dh-state')?.textContent || ''), { timeout: 20000 }).catch(() => {});
const state = await page.evaluate(() => document.querySelector('#dh-state')?.textContent || '');
check('كل المستندات اتحمّلت (مفيش فشل)', /^13\/13/.test(state), state.slice(0, 120));

// The requirement count must be the file's own count, computed here from the published file.
const fileTotal = await page.evaluate(async () => {
  const res = await fetch('docs/REQUIREMENTS.md?v=' + Date.now(), { cache: 'no-store' });
  const md = await res.text();
  return md.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l)).length;
});
const shown = await page.evaluate(() => {
  const block = document.querySelector('[data-doc="requirements"]');
  const m = (block?.textContent || '').match(/(\d+)\s*بند/);
  return m ? Number(m[1]) : null;
});
check('عدد بنود المتطلبات في اللوحة = عدد صفوف الملف', shown !== null && shown === fileTotal, `اللوحة ${shown} · الملف ${fileTotal}`);

// Search must return real sections with their document named.
await page.evaluate(() => {
  const i = document.querySelector('#dh-q');
  i.value = 'تصدير';
  i.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(400);
const hits = await page.evaluate(() => {
  const box = document.querySelector('#dh-hits');
  return { hidden: box?.hidden, count: box?.querySelectorAll('li').length || 0, first: (box?.querySelector('li')?.textContent || '').slice(0, 70) };
});
check('البحث بيرجع نتائج من المستندات', hits.hidden === false && hits.count > 0, `${hits.count} نتيجة · ${hits.first}`);

// A document that cannot be loaded must say why — never render as an empty row.
const ghost = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/docs-hub.js', document.baseURI).href);
  const rows = await m.loadDocs({ docs: [{ id: 'ghost', path: 'docs/NO-SUCH-DOC.md', ar: 'x', en: 'x', cat: 'dev' }] });
  return rows[0];
});
check('مستند مش موجود بيرجع فشل بسببه', ghost.ok === false && /404/.test(String(ghost.reason)), String(ghost.reason));

// And the panel draws that failure. Locally the file is moved away for the check and put back in a
// finally; on the published site nothing can be moved, so the engine check above carries it.
if (process.env.BASE) {
  skip('اللوحة بتقول إن مستند فشل وليه (404 حقيقي)', 'محتاج ملف يتحرك على القرص');
  skip('ونفس اللوحة شغالة على 390 في حالة الفشل', 'محتاج ملف يتحرك على القرص');
} else {
  renameSync('docs/TESTING.md', 'docs/TESTING.md.bak');
  try {
    const p2 = await browser.newPage();
    await p2.setViewport({ width: 390, height: 844 });
    await p2.setBypassServiceWorker().catch(() => {});
    await p2.goto(BASE + '/', { waitUntil: 'load' });
    await p2.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
    await p2.evaluate(() => { document.getElementById('first-run')?.remove(); window.__pixexls.shell.ui.openSheet('docsHub'); });
    await p2.waitForFunction(() => /12\/13/.test(document.querySelector('#dh-state')?.textContent || ''), { timeout: 20000 }).catch(() => {});
    const failState = await p2.evaluate(() => ({ state: document.querySelector('#dh-state')?.textContent || '', body: (document.querySelector('#dh-list')?.textContent || '') }));
    check('اللوحة بتقول إن مستند فشل وليه', /فشل:/.test(failState.state) && /HTTP 404/.test(failState.body), failState.state.slice(0, 120));
    check('ونفس اللوحة شغالة على 390', await p2.evaluate(() => document.getElementById('sheet')?.hidden === false));
    await p2.close();
  } finally {
    renameSync('docs/TESTING.md.bak', 'docs/TESTING.md');
  }
}

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed${skipped.length ? ` · ${skipped.length} skipped` : ''}`);
process.exit(failed.length ? 1 : 0);
