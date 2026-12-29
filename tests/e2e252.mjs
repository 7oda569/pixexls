// Accessibility audit (req. 127): the panel must run a real audit against the live UI and show numbers
// the user can act on — unnamed buttons, small targets, low contrast, unlabeled fields.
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

const menu = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 400));
  const chip = document.querySelector('[data-open-sheet="a11y"]');
  return { there: !!chip, label: chip?.textContent?.trim() || '' };
});
check('«تدقيق الوصول» موجود في القائمة', menu.there, menu.label);

await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('a11y');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('#a11y-run').click();
  await new Promise((r) => setTimeout(r, 600));
});
const run = await page.evaluate(() => {
  const score = document.querySelector('#a11y-score')?.textContent || '';
  const m = /(\d+)\/100/.exec(score);
  return {
    score: m ? Number(m[1]) : -1,
    text: score,
    out: (document.querySelector('#a11y-out')?.textContent || '').trim().length,
    sections: document.querySelectorAll('#a11y-out .group').length
  };
});
check('التدقيق اشتغل وطلع نتيجة', run.score >= 0 && run.out > 20, run.text.slice(0, 90));
check('النتيجة فوق ٩٠', run.score >= 90, `${run.score}/100`);

const detail = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/a11y-audit.js', document.baseURI).href);
  const rep = m.auditAccessibility(document.getElementById('app') || document.body);
  return { counts: rep.counts, score: m.accessibilityScore(rep) };
});
check('مفيش زرار من غير اسم', detail.counts.unnamedButtons === 0, JSON.stringify(detail.counts));
check('مفيش حقل من غير تسمية', detail.counts.unlabeledFields === 0, JSON.stringify(detail.counts));
check('مفيش نص بتباين ضعيف', detail.counts.lowContrast === 0, JSON.stringify(detail.counts));
check('قاعدة الحجم مذكورة (ديسكتوب ٢٤)', detail.counts.targetRule === 24, String(detail.counts.targetRule));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.screenshot({ path: '/tmp/e2e252-a11y.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
