// Layer renaming must be reachable three ways (req. 249 follow-up): F2, the command palette and a
// double-click on the row. A feature nobody can find is a feature that does not exist.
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
await page.evaluate(() => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.addLayer('shape', { name: 'شكل للاختبار' });
});

// 1) F2
const f2 = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 300));
  document.body.focus();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true }));
  await new Promise((r) => setTimeout(r, 500));
  const input = document.getElementById('layer-rename');
  return { exists: !!input, focused: document.activeElement === input, sheet: !!document.querySelector('.sheet-body') };
});
check('F2 بيفتح خانة إعادة التسمية ويوقف عليها', f2.exists && f2.focused, JSON.stringify(f2));

// 2) rename through that field really renames
const renamed = await page.evaluate(async () => {
  const input = document.getElementById('layer-rename');
  input.value = 'اسم جديد من F2';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return { name: window.__pixexls.store.doc.layers[0]?.name, label: window.__pixexls.store.history.labels.at(-1) };
});
check('والاسم بيتغيّر فعلًا ومن سجل التراجع', renamed.name === 'اسم جديد من F2', `${renamed.name} · ${renamed.label}`);

// 3) command palette
const palette = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  await new Promise((r) => setTimeout(r, 200));
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'تسمية';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  const item = [...document.querySelectorAll('#cp-list .cp-item')].find((b) => /إعادة تسمية الطبقة/.test(b.textContent));
  item?.click();
  await new Promise((r) => setTimeout(r, 1400));
  const input = document.getElementById('layer-rename');
  return { labels, opened: !!input, focused: document.activeElement === input };
});
check('وقايمة الأوامر فيها «إعادة تسمية الطبقة»', palette.labels.some((l) => /إعادة تسمية الطبقة/.test(l)), palette.labels.join(' | ').slice(0, 120));
check('والأمر بيفتح الخانة ويوقف عليها', palette.opened && palette.focused, JSON.stringify({ opened: palette.opened, focused: palette.focused }));

// 4) double-click a row
const dbl = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const row = document.querySelector('.layer-item');
  row?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  const input = document.getElementById('layer-rename');
  return { hasRow: !!row, focused: document.activeElement === input };
});
check('والدبل كليك على صف الطبقة بيفتح التسمية', dbl.hasRow && dbl.focused, JSON.stringify(dbl));

// 5) the shortcut is listed in the shortcuts panel
const listed = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('shortcuts');
  await new Promise((r) => setTimeout(r, 700));
  const text = document.querySelector('.sheet-body')?.textContent || '';
  return { has: /إعادة تسمية الطبقة/.test(text) && /F2/.test(text) };
});
check('والاختصار مكتوب في لوحة الاختصارات', listed.has, String(listed.has));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');
console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
