// API contracts (req. 270): every contract row names exports the module really has in this build, and
// the check fails when one is missing — a contract that cannot fail proves nothing.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const verified = await page.evaluate(async () => {
  const A = await import(new URL('js/engines/api-contract.js', location.href).href);
  const results = await A.verifyAll();
  // A contract naming a function that does not exist must fail.
  const fake = await A.verifyAll.call(null).then(() => null).catch(() => null);
  const broken = A.CONTRACTS.map((c) => ({ ...c }));
  broken[0].exports = [...broken[0].exports, 'thisExportDoesNotExist'];
  const original = A.CONTRACTS.splice(0, A.CONTRACTS.length, ...broken);
  const brokenResults = await A.verifyAll();
  A.CONTRACTS.splice(0, A.CONTRACTS.length, ...original);
  return { results, brokenResults, count: A.CONTRACTS.length, searched: A.search('توكنز').length };
});
check('كل العقود مطابقة للكود', verified.results.every((r) => r.ok), verified.results.filter((r) => !r.ok).map((r) => r.module).join(', ') || `${verified.results.length} موديول`);
check('وعقد بدالة مش موجودة بيفشل', verified.brokenResults.some((r) => !r.ok && r.missing.includes('thisExportDoesNotExist')), JSON.stringify(verified.brokenResults.find((r) => !r.ok) || {}).slice(0, 120));
check('والبحث بيلاقي بالكلمة', verified.searched >= 1, String(verified.searched));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('apiContract');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = body.querySelectorAll('[data-ac]').length;
  body.querySelector('#ac-check')?.click();
  await new Promise((r) => setTimeout(r, 1200));
  const state = body.querySelector('#ac-state')?.textContent?.trim() || '';
  const badges = [...body.querySelectorAll('[data-ac] .badge')].map((b) => b.textContent.trim());
  return { rows, state, badges };
});
check('اللوحة بتعرض كل العقود', panel.rows >= 10, `${panel.rows} عقد`);
check('والزرار بيتحقق ويقول النتيجة', /كل العقود مطابقة/.test(panel.state) && panel.badges.every((b) => /مطابق/.test(b)), `${panel.state} · ${panel.badges.slice(0, 3).join(',')}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'عقود';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«عقود» في البحث بيلاقي اللوحة', search.some((l) => /عقود الواجهات/.test(l)), search.join(' | '));

// The limit belongs where the user reads it: inside the panel, not only in LIMITS.md.
const limitLine = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('apiContract');
  await new Promise((r) => setTimeout(r, 600));
  return document.querySelector('#ac-limit')?.textContent || '';
});
check('حد العقد مكتوب جوه اللوحة نفسها', /مش إن الدالة بتعمل الصح|not that the function does the right thing/.test(limitLine), limitLine.slice(0, 70));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');
console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
