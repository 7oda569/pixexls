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

// 1) F2 — pressed through the browser's own keyboard, not a synthetic event
await page.evaluate(() => window.__pixexls.shell.ui.closeSheet?.());
await wait(400);
await page.evaluate(() => document.body.focus());
const f2 = await page.evaluate(async () => {
  const before = { active: document.activeElement?.tagName, input: !!document.getElementById('layer-rename') };
  return before;
});
await page.keyboard.press('F2');
await wait(800);
const f2after = await page.evaluate(() => {
  const input = document.getElementById('layer-rename');
  return { exists: !!input, focused: document.activeElement === input, activeId: document.activeElement?.id || document.activeElement?.tagName };
});
check('F2 (ضغطة كيبورد حقيقية) بيفتح الخانة ويوقف عليها', f2.input === false && f2after.exists && f2after.focused, JSON.stringify({ before: f2, after: f2after }));

// 2) rename through that field really renames
const renamed = await page.evaluate(async () => {
  const input = document.getElementById('layer-rename');
  input.value = 'اسم جديد من F2';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return { name: window.__pixexls.store.doc.layers[0]?.name, label: window.__pixexls.store.history.labels.at(-1) };
});
check('والاسم بيتغيّر فعلًا ومن سجل التراجع', renamed.name === 'اسم جديد من F2', `${renamed.name} · ${renamed.label}`);

// 3) command palette — measured the way a person experiences it: from the real key press until the
// rename field has focus, cold (first ever open, chunk not loaded yet) and warm (right after).
const journey = async () => {
  await page.evaluate(() => { window.__t0 = performance.now(); });
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  const openMs = await page.waitForFunction(() => (document.activeElement?.id === 'cp-input' ? Math.round(performance.now() - window.__t0) : false), { polling: 'raf', timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
  await page.keyboard.type('F2', { delay: 0 });
  await page.waitForFunction(() => document.querySelectorAll('#cp-list .cp-item').length > 0, { polling: 'raf', timeout: 10000 }).catch(() => {});
  const first = await page.evaluate(() => (document.querySelector('#cp-list .cp-item')?.textContent || '').trim().slice(0, 40));
  await page.keyboard.press('Enter');
  const focusMs = await page.waitForFunction(() => (document.activeElement?.id === 'layer-rename' ? Math.round(performance.now() - window.__t0) : false), { polling: 'raf', timeout: 10000 }).then((h) => h.jsonValue()).catch(() => null);
  await page.evaluate(() => {
    const input = document.getElementById('layer-rename');
    if (input) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.__pixexls.shell.closePalette?.();
  });
  await new Promise((r) => setTimeout(r, 300));
  return { openMs, focusMs, first };
};
const cold = await journey();
const warm = await journey();
const show = (m) => `فتح القايمة ${m.openMs}ms · لحد التركيز على الخانة ${m.focusMs}ms`;
check('قايمة الأوامر بتفتح بالكيبورد وبتوصل لخانة إعادة التسمية (بارد)', cold.focusMs !== null, show(cold));
check('ونفس الرحلة بعد أول مرة (دافي)', warm.focusMs !== null, show(warm));
check('والرحلة كلها في أقل من ثانية في الحالتين', cold.focusMs !== null && warm.focusMs !== null && cold.focusMs < 1000 && warm.focusMs < 1000, `بارد ${cold.focusMs}ms · دافي ${warm.focusMs}ms`);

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

// 6) F2 verifiable without a key-pressing tool: the app records the last time it saw F2, and the
// shortcuts panel shows it. Close, press, reopen — the time changes. No tool has to press F2 to check
// that the record is real; anyone who presses it sees the line move.
const beforeLine = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('shortcuts');
  await new Promise((r) => setTimeout(r, 700));
  return document.querySelector('#kb-f2-state')?.textContent || '';
});
await page.evaluate(() => window.__pixexls.shell.ui.closeSheet?.());
await wait(300);
await page.evaluate(() => document.body.focus());
await page.keyboard.press('F2');
await wait(500);
await page.evaluate(() => {
  const input = document.getElementById('layer-rename');
  if (input) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
});
await wait(300);
const afterLine = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('shortcuts');
  await new Promise((r) => setTimeout(r, 700));
  return document.querySelector('#kb-f2-state')?.textContent || '';
});
check('لوحة الاختصارات بتعرض آخر مرة F2 وصلت', /آخر مرة وصلت/.test(beforeLine), beforeLine.slice(0, 60));
check('والضغطة الحقيقية بتغيّر الوقت اللي في اللوحة', afterLine !== beforeLine && /آخر مرة وصلت/.test(afterLine), `${beforeLine.slice(0, 30)} → ${afterLine.slice(0, 30)}`);
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');
console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
