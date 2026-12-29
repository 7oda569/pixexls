// Duplicate DOM ids (found via the smart-layout clash, 29 Dec): an id used twice in the page makes one
// button unreachable — querySelector returns the other element, and clicks land in the wrong place.
// This sweep opens every panel and checks the whole document, not just the panel.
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

const kinds = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 400));
  return [...document.querySelectorAll('[data-open-sheet]')].map((b) => b.dataset.openSheet);
});
check('القائمة فيها اللوحات', kinds.length > 10, `${kinds.length} لوحة`);

const dupes = [];
for (const kind of kinds) {
  await page.evaluate(async (k) => {
    try { await window.__pixexls.shell.ui.openSheet(k); } catch { /* the panel boundary handles it */ }
    await new Promise((r) => setTimeout(r, 260));
  }, kind);
  const found = await page.evaluate(() => {
    const seen = new Map();
    for (const el of document.querySelectorAll('[id]')) {
      const id = el.id;
      if (!id) continue;
      seen.set(id, (seen.get(id) || 0) + 1);
    }
    return [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id}×${n}`);
  });
  if (found.length) dupes.push(`${kind}: ${found.slice(0, 4).join(', ')}`);
  await page.evaluate(() => window.__pixexls.shell.ui.closeSheet?.());
  await wait(60);
}
check('مفيش معرّفات مكرّرة في أي لوحة', dupes.length === 0, dupes.slice(0, 6).join(' | '));

const base = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id}×${n}`);
});
check('ولا في الواجهة الأساسية', base.length === 0, base.slice(0, 6).join(', '));

// A click on a panel button must land on that panel's button, not on a namesake elsewhere.
const landed = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 400));
  const inPanel = document.querySelector('#sheet-body #slx-apply');
  const sameIdElsewhere = [...document.querySelectorAll('#slx-apply')].filter((el) => !document.querySelector('#sheet-body')?.contains(el));
  return { inPanel: !!inPanel, elsewhere: sameIdElsewhere.length };
});
check('زرار «رتّب التحديد» موجود جوّا اللوحة وبس', landed.inPanel && landed.elsewhere === 0, JSON.stringify(landed));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
