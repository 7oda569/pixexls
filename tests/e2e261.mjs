// The resize base has to survive undo and a save/reload (review, 29 Dec): after Ctrl+Z, and after
// reopening a project saved while scaled, returning to the original size must still be exact.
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
await wait(600);

const made = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.newDocument({ name: 'أساس', width: 1080, height: 1080, background: 'white' });
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const l = store.addLayer('shape', { name: `شكل ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 150, y: 80 + i * 160, w: 400, h: 240, fill: '#4FD1C5' }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  const t = store.addLayer('text', { name: 'عنوان' });
  store.updateLayer(t.id, { x: 60, y: 700, w: 600, h: 120, text: 'عنوان', color: '#111111', size: 64 }, { label: 't', coalesce: false });
  ids.push(t.id);
  const snap = () => store.doc.layers.filter((l) => ids.includes(l.id)).map((l) => [l.x, l.y, l.w, l.h, l.size ?? null]);
  return { ids, docId: store.doc.id, original: snap() };
});

// 1) undo after resizing must keep the base
const afterUndo = await page.evaluate(({ ids }) => {
  const { store } = window.__pixexls;
  const snap = () => store.doc.layers.filter((l) => ids.includes(l.id)).map((l) => [l.x, l.y, l.w, l.h, l.size ?? null]);
  store.resizeCanvas(600, 1600, { scaleContent: true });
  store.resizeCanvas(9000, 1200, { scaleContent: true });
  store.undo();
  const bases = store.doc.layers.filter((l) => ids.includes(l.id)).map((l) => l.base ? [l.base.w, l.base.h] : null);
  store.resizeCanvas(1080, 1080, { scaleContent: true });
  return { bases, back: snap(), canvas: [store.doc.width, store.doc.height] };
}, made);
const basesPresent = afterUndo.bases.every((b) => Array.isArray(b) && b[0] > 0);
check('بعد التراجع، قاعدة الأصل لسه موجودة', basesPresent, JSON.stringify(afterUndo.bases));
check('والرجوع لمقاس الأصل دقيق بعد التراجع', JSON.stringify(afterUndo.back) === JSON.stringify(made.original), JSON.stringify({ back: afterUndo.back, was: made.original }));

// 2) save while scaled, reload, reopen, come back to the original size
const scaledSaved = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.resizeCanvas(600, 1600, { scaleContent: true });
  await store.saveProject();
  return { canvas: [store.doc.width, store.doc.height], base: store.doc.resizeBase };
});
check('اتحفظ وهو محجّم ومعاه قاعدة الأصل', scaledSaved.canvas[0] === 600 && scaledSaved.base && scaledSaved.base.width === 1080, JSON.stringify(scaledSaved));

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
const afterReload = await page.evaluate(async ({ docId, ids }) => {
  const { store } = window.__pixexls;
  await store.openProject(docId);
  const base = store.doc.resizeBase;
  const bases = store.doc.layers.filter((l) => ids.includes(l.id)).map((l) => l.base ? [l.base.w, l.base.h] : null);
  store.resizeCanvas(1080, 1080, { scaleContent: true });
  const back = store.doc.layers.filter((l) => ids.includes(l.id)).map((l) => [l.x, l.y, l.w, l.h, l.size ?? null]);
  return { base, bases, back };
}, made);
check('بعد إعادة الفتح، قاعدة الأصل رجعت من الملف', afterReload.base && afterReload.base.width === 1080 && afterReload.bases.every((b) => Array.isArray(b)), JSON.stringify({ base: afterReload.base, bases: afterReload.bases }));
check('والرجوع لمقاس الأصل دقيق بعد الريلود', JSON.stringify(afterReload.back) === JSON.stringify(made.original), JSON.stringify({ back: afterReload.back, was: made.original }));

// 3) the layout panel is reachable and its ids are unique
const reachable = await page.evaluate(async () => {
  const { shell } = window.__pixexls;
  await shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 400));
  const chip = document.querySelector('[data-open-sheet="smartLayout"]');
  chip?.click();
  for (let i = 0; i < 40 && !document.querySelector('#slx-apply'); i += 1) await new Promise((r) => setTimeout(r, 100));
  return {
    apply: document.querySelectorAll('#slx-apply').length,
    oldId: document.querySelectorAll('#sl-apply').length,
    modes: document.querySelectorAll('#slx-modes [data-mode]').length,
    title: document.querySelector('#sheet-title')?.textContent?.trim() || ''
  };
});
check('لوحة التخطيط بتوصل من القائمة وزرارها موجود مرة واحدة', reachable.apply === 1 && reachable.modes === 4, JSON.stringify(reachable));
check('مفيش تعارض في المعرّفات مع بانر الإعدادات', reachable.oldId <= 1, String(reachable.oldId));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.screenshot({ path: '/tmp/e2e261-base.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
