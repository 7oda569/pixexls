// A smart layout must survive a save and a reload (req. 49): the arrangement is stored on the document,
// so reopening the project and resizing must replay it — not fall back to loose layers.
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

const made = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  store.newDocument({ name: 'محفوظ', width: 1080, height: 1080, background: 'transparent' });
  const ids = [];
  for (let i = 0; i < 4; i += 1) {
    const l = store.addLayer('shape', { name: `شكل ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 40, y: 40 + i * 60, w: 400, h: 200, fill: '#4FD1C5' }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector('#slx-modes [data-mode="grid"]').click();
  document.querySelector('#slx-gap').value = '32';
  document.querySelector('#slx-pad').value = '48';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  shell.ui.closeSheet?.();
  await store.saveProject();
  const snap = () => ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y, l.w, l.h]; });
  return { ids, docId: store.doc.id, arranged: snap(), hasLayout: !!store.doc.smartLayout };
});
check('التخطيط اتطبق واتحفظ مع المشروع', made.hasLayout && made.arranged.length === 4, JSON.stringify(made.arranged));

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

const reopened = await page.evaluate(async (docId) => {
  const { store } = window.__pixexls;
  const ok = await store.openProject(docId);
  const snap = () => store.doc.layers.filter((l) => l.name?.startsWith('شكل')).map((l) => [l.x, l.y, l.w, l.h]);
  return { ok, boxes: snap(), hasLayout: !!store.doc.smartLayout, layoutMode: store.doc.smartLayout?.mode, canvas: [store.doc.width, store.doc.height] };
}, made.docId);
check('المشروع فتح والتخطيط لسه معاه', reopened.ok && reopened.hasLayout && reopened.layoutMode === 'grid', JSON.stringify({ mode: reopened.layoutMode, canvas: reopened.canvas }));
check('الطبقات رجعت في مكانها المحفوظ', JSON.stringify(reopened.boxes) === JSON.stringify(made.arranged), JSON.stringify({ now: reopened.boxes, was: made.arranged }));

const afterResize = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const snap = () => store.doc.layers.filter((l) => l.name?.startsWith('شكل')).map((l) => [l.x, l.y, l.w, l.h]);
  const before = snap();
  store.resizeCanvas(1600, 900);
  const wide = snap();
  store.resizeCanvas(1080, 1080);
  const back = snap();
  return { before, wide, back };
});
check('بعد الفتح، تغيير المقاس بيعيد التخطيط', JSON.stringify(afterResize.wide) !== JSON.stringify(afterResize.before), JSON.stringify({ wide: afterResize.wide.slice(0, 2) }));
check('والرجوع بيرجّع نفس التخطيط بالبكسل', JSON.stringify(afterResize.back) === JSON.stringify(afterResize.before), JSON.stringify({ back: afterResize.back, was: afterResize.before }));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(async () => { window.__pixexls.shell.ui.openSheet('smartLayout'); });
await wait(400);
await page.screenshot({ path: '/tmp/e2e258-persist.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
