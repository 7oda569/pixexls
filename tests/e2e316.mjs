// Prompt versions (req. 296): a named prompt the user keeps, restores and compares. Versions must be
// independent of the rolling history — clearing the history may not delete them.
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
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); localStorage.removeItem('pixexls.prompt.versions.v1'); localStorage.removeItem('pixexls.prompts.v1'); });

const opened = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('prompt');
  await new Promise((r) => setTimeout(r, 900));
  return { open: document.getElementById('sheet')?.hidden === false, hasSection: !!document.querySelector('#pb-version-save') };
});
check('قسم النسخ موجود في باني البرومبت', opened.open && opened.hasSection, JSON.stringify(opened));

// Build a prompt, save it as a named version.
const first = await page.evaluate(async () => {
  const input = document.querySelector('#pb-idea');
  input.value = 'قهوة مختصة على طاولة خشب';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#pb-build').click();
  await new Promise((r) => setTimeout(r, 700));
  document.querySelector('#pb-version-name').value = 'نسخة أولى';
  document.querySelector('#pb-version-save').click();
  await new Promise((r) => setTimeout(r, 500));
  return {
    msg: document.querySelector('#pb-version-msg')?.textContent || '',
    rows: [...document.querySelectorAll('#pb-versions [data-pv-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    stored: JSON.parse(localStorage.getItem('pixexls.prompt.versions.v1') || '[]').length
  };
});
check('نسخة بتتحفظ باسمها', first.stored === 1 && first.rows.some((r) => /نسخة أولى/.test(r)), first.msg.slice(0, 60));

// A second version with different settings, then compare.
const second = await page.evaluate(async () => {
  const ratioBtn = [...document.querySelectorAll('#sheet [data-opt-key="ratio"]')].find((b) => b.dataset.optVal === '1:1');
  ratioBtn.click();
  await new Promise((r) => setTimeout(r, 500));
  document.querySelector('#pb-build').click();
  await new Promise((r) => setTimeout(r, 700));
  document.querySelector('#pb-version-name').value = 'نسخة مربعة';
  document.querySelector('#pb-version-save').click();
  await new Promise((r) => setTimeout(r, 500));
  const versions = JSON.parse(localStorage.getItem('pixexls.prompt.versions.v1') || '[]');
  const diffBtn = [...document.querySelectorAll('[data-pv-diff]')][0];
  diffBtn?.click();
  await new Promise((r) => setTimeout(r, 300));
  return {
    stored: versions.length,
    ratios: versions.map((v) => v.ratio),
    pair: diffBtn ? diffBtn.dataset.pvDiff : '',
    diff: document.querySelector('#pb-diff-out')?.textContent || ''
  };
});
check('نسخة تانية بتتحفظ', second.stored === 2, String(second.stored));
check('«قارن» بيقول اللي اتغيّر بالاسم', /ratio|إعدادات اتغيّرت|كلمات/.test(second.diff), `${(second.ratios || []).join('/')} · ${second.pair} · ${second.diff.replace(/\s+/g, ' ').slice(0, 70)}`);

// Restore an older version and check the builder took it.
const restored = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('[data-pv-restore]')].pop();
  btn?.click();
  await new Promise((r) => setTimeout(r, 600));
  return { msg: document.querySelector('#pb-version-msg')?.textContent || '', out: document.querySelector('#pb-out')?.value || '' };
});
check('«رجّعه» بيرجّع البرومبت للباني', /رجّعنا/.test(restored.msg) && restored.out.length > 10, restored.out.slice(0, 60));

// Clearing the rolling history must not touch saved versions.
const cleared = await page.evaluate(async () => {
  document.querySelector('#pb-history-clear')?.click();
  await new Promise((r) => setTimeout(r, 400));
  return { versions: JSON.parse(localStorage.getItem('pixexls.prompt.versions.v1') || '[]').length, note: document.querySelector('#pb-note')?.textContent || '' };
});
check('مسح السجل مبيلمسش النسخ المحفوظة', cleared.versions === 2, cleared.note.slice(0, 60));

const del = await page.evaluate(async () => {
  document.querySelector('[data-pv-delete]')?.click();
  await new Promise((r) => setTimeout(r, 400));
  return JSON.parse(localStorage.getItem('pixexls.prompt.versions.v1') || '[]').length;
});
check('والنسخة بتتحذف لوحدها', del === 1, String(del));

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
