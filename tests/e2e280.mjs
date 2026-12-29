// Consistency audit (req. 350): the app checks its own surface — duplicate ids, dead menu rows,
// untranslated strings, unnamed controls, terminology drift — and reports zeros with counts.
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
await wait(800);

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('consistency');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  return {
    summary: body.querySelector('#cs-summary')?.textContent?.trim() || '',
    rows: [...body.querySelectorAll('#cs-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
    hasRun: !!body.querySelector('#cs-run')
  };
});
check('لوحة تدقيق الاتساق بتفتح وبتشتغل لوحدها', panel.hasRun && panel.rows.length === 5, String(panel.rows.length));
check('والنتيجة بتقول مفيش مشكلة عالية', /مفيش مشكلة عالية|No high-severity/.test(panel.summary), panel.summary);
check('وكل بند بيقول عدده', panel.rows.every((r) => /\d/.test(r)), panel.rows.slice(0, 2).join(' | '));

const zeros = await page.evaluate(async () => {
  const { auditSurface } = await import(new URL('js/engines/consistency-audit.js', location.href).href);
  const known = ['layers','text','adjust','transform','doc','projects','filters','mask','shapes','smartLayout','templates','perspective','videoLayer','videoTrim','faceSwap','assets','aiKilo','history','versions','export','share','plugins','ocr','prompt','scene3d','ai','analysis','extract','assistant','workflow','apiKeys','pages','settingsIO','chat','a11y','guide','about','shortcuts','review','approvals','orchestrator','aiPermissions','compare','theme','chart','consistency','menu'];
  const menu = [...document.querySelectorAll('[data-open-sheet]')].map((b) => ({ kind: b.dataset.openSheet, label: b.textContent.trim() }));
  const res = auditSurface({ root: document, menuItems: menu, knownSheets: known });
  return { counts: res.findings.map((f) => f.id + ':' + f.items.length), high: res.high, ok: res.ok };
});
check('مفيش معرّفات مكررة', zeros.counts.includes('duplicate-ids:0'), zeros.counts.join(' '));
check('مفيش صف قائمة بيوعد بحاجة مش موجودة', zeros.counts.includes('dead-menu:0'), zeros.counts.join(' '));
check('مفيش نصوص مش مترجمة', zeros.counts.includes('untranslated:0'));
check('مفيش عنصر من غير اسم', zeros.counts.includes('unnamed:0'), zeros.counts.join(' '));
check('مفيش كلمة بأكتر من شكل', zeros.counts.includes('terminology:0'));
check('والفحص نفسه ناجح', zeros.ok === true && zeros.high === 0);

const inPanels = await page.evaluate(async () => {
  const { auditSurface } = await import(new URL('js/engines/consistency-audit.js', location.href).href);
  const out = {};
  for (const kind of ['layers', 'mask', 'chart', 'theme', 'approvals']) {
    await window.__pixexls.shell.ui.openSheet(kind);
    await new Promise((r) => setTimeout(r, 700));
    const res = auditSurface({ root: document, menuItems: [], knownSheets: [] });
    out[kind] = res.findings.filter((f) => f.severity !== 'low').map((f) => f.id + ':' + f.items.length).join(' ');
  }
  return out;
});
const panelIssues = Object.entries(inPanels).filter(([, v]) => !/duplicate-ids:0/.test(v) || !/unnamed:0/.test(v));
check('اللوحات نفسها نضيفة كمان', panelIssues.length === 0, JSON.stringify(inPanels).slice(0, 200));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => { await window.__pixexls.shell.ui.openSheet('consistency'); });
await wait(800);
await page.screenshot({ path: '/tmp/e2e280-consistency.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
