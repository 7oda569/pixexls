// Open-source compliance (req. 443): every shipped third-party component must be in the licence document.
// The check reads the published document, so the test proves the panel follows the file — including
// reporting a component as undocumented when the document does not name it.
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
await page.evaluate(() => document.getElementById('first-run')?.remove());

const opened = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('ossCompliance');
  await new Promise((r) => setTimeout(r, 1600));
  return {
    open: document.getElementById('sheet')?.hidden === false,
    state: document.querySelector('#os-state')?.textContent || '',
    rows: [...document.querySelectorAll('[data-os-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim())
  };
});
check('اللوحة بتفتح وبتفحص', opened.open && opened.rows.length >= 2, opened.state.slice(0, 90));
check('نواة ffmpeg ظاهرة بترخيصها', opened.rows.some((r) => /@ffmpeg\/core/.test(r) && /GPL-2\.0-or-later/.test(r)), (opened.rows[0] || '').slice(0, 80));
check('ومكتوب إنها موثّقة في مستند التراخيص', /كل المكوّنات موثّقة/.test(opened.state), opened.state.slice(0, 90));

// The engine refuses to call something documented when the document does not name it.
const audit = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/oss-compliance.js', document.baseURI).href);
  const empty = m.audit('| المكوّن | الترخيص |\n|---|---|\n| كود المشروع | MIT |');
  const real = m.audit('# empty');
  return { emptyMissing: empty.missing.map((x) => x.id), emptyOk: empty.ok, realOk: real.ok, realMissing: real.missing.length };
});
check('مستند فاضي = كل المكوّنات مش موثّقة', audit.emptyOk === false && audit.emptyMissing.includes('ffmpeg-core'), audit.emptyMissing.join(' · '));
check('ومستند مش موجود = فحص مش مكتمل مش «تمام»', audit.realOk === false, String(audit.realMissing));

// The licence document must be reachable from the app, and it must carry the licence text/source links.
const doc = await page.evaluate(async () => {
  const res = await fetch(`docs/LICENSES.md?v=${Date.now()}`, { cache: 'no-store' });
  const text = await res.text();
  return { ok: res.ok, hasGpl: /GPL-2\.0-or-later/.test(text), hasSource: /github\.com\/ffmpegwasm/.test(text) };
});
check('مستند التراخيص فيه الترخيص ومصدر الكود', doc.ok && doc.hasGpl && doc.hasSource);

const openedDoc = await page.evaluate(async () => {
  document.querySelector('#os-open-doc')?.click();
  await new Promise((r) => setTimeout(r, 1200));
  return /مركز المساعدة والتوثيق/.test(document.querySelector('#sheet')?.innerText || '');
});
check('«افتح مستند التراخيص» بيودّي لمركز المساعدة', openedDoc === true);

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
