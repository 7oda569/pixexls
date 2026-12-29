// Failure states (req. 345): every panel the menu offers must open, say something, and close again.
// A panel that throws, or one that leaves the app behind a stuck overlay, is a dead end the user
// cannot get out of — that is what this test hunts.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(900);

const kinds = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 400));
  return [...document.querySelectorAll('[data-open-sheet]')].map((b) => b.dataset.openSheet);
});
check('القائمة فيها لوحات', kinds.length > 10, `${kinds.length} لوحة`);

// Open every panel in turn. Each one has to render a title and a body, and close cleanly.
const bad = [];
for (const kind of kinds) {
  const before = pageErrors.length;
  const opened = await page.evaluate(async (k) => {
    try {
      await window.__pixexls.shell.ui.openSheet(k);
      await new Promise((r) => setTimeout(r, 260));
      const sheet = document.querySelector('#sheet') || document.querySelector('.sheet');
      const title = document.querySelector('#sheet-title')?.textContent?.trim() || '';
      const body = document.querySelector('#sheet-body') || document.querySelector('.sheet-body');
      const bodyLen = body ? body.innerHTML.length : 0;
      return { title, bodyLen, visible: sheet ? !sheet.hidden : false };
    } catch (err) { return { error: String(err && err.message || err) }; }
  }, kind);
  const closed = await page.evaluate(() => {
    window.__pixexls.shell.ui.closeSheet?.();
    const scrim = document.querySelector('#scrim') || document.querySelector('.scrim');
    return { hidden: scrim ? scrim.hidden : true, stillOpen: !!(document.querySelector('#sheet') && !document.querySelector('#sheet').hidden) };
  });
  const threw = pageErrors.length > before;
  if (opened.error || threw || !opened.bodyLen || !closed.hidden) {
    bad.push({ kind, ...opened, ...closed, threw });
  }
  await wait(40);
}
check('كل لوحة بتفتح بمحتوى وتقفل من غير ما توقع البرنامج', bad.length === 0, bad.slice(0, 4).map((b) => `${b.kind}: ${b.error || b.title || 'فاضية'}${b.threw ? ' (خطأ)' : ''}${!b.hidden ? ' (علقت مفتوحة)' : ''}`).join(' | ') || `كل الـ${kinds.length} تمام`);

// After the sweep the app must still take input: draw a layer and undo it.
const alive = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const l = store.addLayer('shape', { name: 'بعد الجولة', shape: 'rect' });
  store.updateLayer(l.id, { x: 20, y: 20, w: 120, h: 90, fill: '#4FD1C5' }, { label: 'after-sweep', coalesce: false });
  // Two commits went in (add + fill), so two undos are what returns to the starting point.
  store.undo(); store.undo();
  return { before, after: store.doc.layers.length, undoWorked: store.doc.layers.length === before };
});
check('البرنامج لسه بيستجيب بعد ما فتحنا كل اللوحات', alive.undoWorked, `طبقات ${alive.before} → ${alive.after}`);

// An error raised while a panel is open must show the bar and leave the panel usable.
// Fresh page: 23 panels were opened and closed above, and that state must not decide this check.
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
const midError = await page.evaluate(async () => {
  const ui = window.__pixexls.shell.ui;
  await ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 300));
  const openedFirst = !document.querySelector('#sheet')?.hidden;
  window.dispatchEvent(new ErrorEvent('error', { message: 'mid-panel', error: new Error('mid-panel') }));
  // Poll instead of one fixed wait, and read the state BEFORE the cleanup clicks below:
  // the earlier version clicked the bar's close button and then asked whether the bar was visible.
  let bar = null;
  for (let i = 0; i < 60; i += 1) {
    const b = document.querySelector('#health-bar');
    if (b && !b.hidden) { bar = b; break; }
    await new Promise((r) => setTimeout(r, 50));
  }
  const barShown = !!bar && !bar.hidden;
  const barText = bar ? bar.textContent.trim().slice(0, 24) : '';
  const sheetEl = document.querySelector('#sheet');
  const sheetStillThere = !!sheetEl && !sheetEl.hidden;
  const bodyLen = (document.querySelector('#sheet-body') || {}).innerHTML?.length || 0;
  // Cleanup after the measurements: dismiss the bar and close the panel.
  document.querySelector('#hb-close')?.click();
  ui.closeSheet?.();
  return { openedFirst, barShown, barText, sheetStillThere, bodyLen };
});
// Failure state (req. 345): a crash raised while a panel is open must say something and leave the
// panel usable. The earlier FAIL was this check clicking the bar's close button before reading it;
// trap-probes on the live site show the bar in <50ms (no sheet / sheet open / after reload).
check('خطأ وسط لوحة مفتوحة', midError.openedFirst && midError.barShown && midError.sheetStillThere, JSON.stringify(midError));

if (pageErrors.length) check('مفيش أخطاء صفحة في الجولة', false, pageErrors.slice(0, 3).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
