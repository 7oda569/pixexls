// Issue reporting (req. 391): write a report, see exactly what goes with it, copy / save / download.
// No server, no account — and the panel says so instead of pretending it sent something.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => { localStorage.removeItem('pixexls.issueReports.v1'); document.querySelector('#fr-skip')?.click(); });
await wait(900);

// opened from the Help menu, like a person would
const fromMenu = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('[data-menu]')].find((b) => /مساعدة|Help/.test(b.textContent));
  help.click();
  await new Promise((r) => setTimeout(r, 200));
  const row = [...document.querySelectorAll('.menu-pop button, .menu-pop [data-mi]')].find((b) => /الإبلاغ عن مشكلة|Report an issue/.test(b.textContent));
  const had = !!row;
  row?.click();
  await new Promise((r) => setTimeout(r, 700));
  return { had, title: document.querySelector('#sheet-title')?.textContent?.trim() || '', body: !!document.querySelector('.sheet-body #ir-what') };
});
check('البلاغ موجود في قائمة المساعدة وبيفتح', fromMenu.had && fromMenu.body, fromMenu.title);

const panel = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const kinds = body.querySelectorAll('[data-kind]').length;
  const preview = body.querySelector('#ir-preview')?.textContent || '';
  const noServer = /مفيش سيرفر|No server/.test(body.textContent);
  return { kinds, preview, noServer };
});
check('فيها ٥ أنواع بلاغ', panel.kinds === 5, String(panel.kinds));
check('والمعاينة بتوريك اللي هيتشال قبل ما تبعته', /Version|الإصدار/.test(panel.preview) && /Last commands|آخر الأوامر|Diagnostics|بيانات الجهاز/.test(panel.preview));
check('وبتقول إن مفيش سيرفر ومفيش إرسال تلقائي', panel.noServer);

const filled = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const set = (sel, v) => { const el = body.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  body.querySelector('[data-kind="wrong"]').click();
  set('#ir-what', 'صدّرت PDF والنص العربي طلع مربعات');
  set('#ir-expected', 'النص العربي يطلع زي ما هو في التصميم');
  set('#ir-steps', '١) افتح تصميم فيه نص عربي\n٢) تصدير PDF');
  await new Promise((r) => setTimeout(r, 300));
  const preview = body.querySelector('#ir-preview').textContent;
  // the design name must not be in the report unless the person ticks the box
  const docName = window.__pixexls.shell.store.doc?.name || '';
  const beforeNames = docName ? preview.includes(docName) : false;
  body.querySelector('#ir-names').click();
  await new Promise((r) => setTimeout(r, 250));
  const withNames = body.querySelector('#ir-preview').textContent;
  body.querySelector('#ir-names').click();
  await new Promise((r) => setTimeout(r, 250));
  body.querySelector('#ir-save').click();
  await new Promise((r) => setTimeout(r, 300));
  const savedText = body.querySelector('#ir-count').textContent;
  return { preview, beforeNames, withNames, docName, savedText, state: body.querySelector('#ir-state').textContent };
});
check('التقرير بيشيل اللي كتبته', /مربعات/.test(filled.preview) && /تصدير PDF/.test(filled.preview));
check('اسم التصميم مش بيتشال افتراضيًا', filled.beforeNames === false && (!filled.docName || !filled.preview.includes(filled.docName)), filled.docName);
check('ولما تعلّم عليه بيتشال', !filled.docName || filled.withNames.includes(filled.docName));
check('والحفظ بيعدّ البلاغات', /1 بلاغ|1 report/.test(filled.savedText), filled.savedText);

const persisted = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('issue');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  return { count: body.querySelector('#ir-count').textContent, rows: body.querySelectorAll('#ir-list li').length };
});
check('والبلاغ بيفضل بعد ما تقفل وتفتح', /1 بلاغ|1 report/.test(persisted.count) && persisted.rows === 1, persisted.count);

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/issue-report.js', location.href).href);
  const ctx = m.collectContext(window.__pixexls.shell.store, { includeNames: false });
  const report = m.buildReport({ kind: 'bug', what: 'اختبار', context: ctx });
  const name = m.reportFileName(report);
  return { hasVersion: !!ctx.version, hasCommands: Array.isArray(ctx.commands), name, bodyLines: report.body.split('\n').length, version: ctx.version };
});
check('السياق فيه الإصدار وآخر الأوامر', engine.hasVersion && engine.hasCommands && engine.bodyLines > 8, `${engine.version} · ${engine.bodyLines} سطر`);
check('واسم الملف واضح', /^pixexls-report-.*\.txt$/.test(engine.name), engine.name);

// a crashed panel offers the report with the panel name already in the box
const crash = await page.evaluate(async () => {
  window.__pixexls.shell.ui.showPanelError('chart', {}, new Error('boom for the test'));
  await new Promise((r) => setTimeout(r, 300));
  const btn = document.querySelector('#pe-report');
  const had = !!btn;
  btn?.click();
  await new Promise((r) => setTimeout(r, 700));
  const what = document.querySelector('.sheet-body #ir-what')?.value || '';
  const kindOn = document.querySelector('.sheet-body [data-kind="crash"]')?.classList.contains('on');
  return { had, what, kindOn };
});
check('لوحة وقعت بتعرض «بلّغ عن المشكلة»', crash.had && /chart/.test(crash.what) && crash.kindOn === true, crash.what);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.closeSheet?.();
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  const run = async (q) => {
    window.__pixexls.shell.closePalette?.();
    window.__pixexls.shell.openPalette();
    await new Promise((r) => setTimeout(r, 200));
    const i = document.querySelector('#cp-input');
    i.value = q;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
    window.__pixexls.shell.closePalette();
    return labels;
  };
  return { a: await run('مشكلة'), b: await run('بق') };
});
check('«مشكلة» و«بق» بيلاقوا البلاغ', search.a.some((l) => /الإبلاغ/.test(l)) && search.b.some((l) => /الإبلاغ/.test(l)), JSON.stringify(search).slice(0, 120));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
