// Layer order in a layout (req. 49), checked the way the reviewer checked it: read the card order from
// the layers panel top-to-bottom, arrange, then match each NAME to where it landed. The first card in
// the panel must be the rightmost item of a row (and of each grid row).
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

const setup = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  store.newDocument({ name: 'ترتيب', width: 1080, height: 1080, background: 'transparent' });
  const names = ['الأول', 'التاني', 'التالت'];
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const l = store.addLayer('shape', { name: names[i], shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 60, y: 40 + i * 90, w: 648, h: 270, fill: ['#ff3b30', '#34c759', '#0a84ff'][i] }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  // Read the panel order exactly as the user sees it: cards top to bottom.
  await shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 500));
  const cards = [...document.querySelectorAll('#sheet-body .layer-item[data-id]')].map((el) => ({
    id: el.dataset.id,
    name: el.querySelector('.layer-name')?.textContent?.trim() || el.textContent.trim().slice(0, 20)
  }));
  shell.ui.closeSheet?.();
  return { ids, cards };
});
check('اللوحة فيها ٣ كروت بأسماء', setup.cards.length >= 3, JSON.stringify(setup.cards.slice(0, 4)));

const arrange = async (mode) => page.evaluate(async ({ mode, ids }) => {
  const { store, shell } = window.__pixexls;
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector(`#slx-modes [data-mode="${mode}"]`).click();
  document.querySelector('#slx-gap').value = '40';
  document.querySelector('#slx-pad').value = '40';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  shell.ui.closeSheet?.();
  return ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return { id, name: l.name, x: l.x, y: l.y, w: l.w }; });
}, { mode, ids: setup.ids });

const rowPlaced = await arrange('row');
const byPanel = setup.cards.filter((c) => setup.ids.includes(c.id));
const placedById = new Map(rowPlaced.map((p) => [p.id, p]));
const rowOrder = byPanel.map((c) => ({ name: c.name, x: placedById.get(c.id)?.x, y: placedById.get(c.id)?.y }));
const rightmost = Math.max(...rowPlaced.map((p) => p.x));
check('صف: أول كارت في اللوحة = أقصى اليمين', rowOrder[0] && rowOrder[0].x === rightmost, JSON.stringify(rowOrder));
const descending = rowOrder.every((r, i) => i === 0 || r.x < rowOrder[i - 1].x);
check('صف: كل كارت اللي بعده على شماله', descending, JSON.stringify(rowOrder.map((r) => [r.name, r.x])));

const gridPlaced = await arrange('grid');
const gridById = new Map(gridPlaced.map((p) => [p.id, p]));
const gridOrder = byPanel.map((c) => ({ name: c.name, x: gridById.get(c.id)?.x, y: gridById.get(c.id)?.y }));
const firstRowY = gridOrder[0]?.y;
const firstRow = gridOrder.filter((g) => g.y === firstRowY);
check('شبكة: أول كارت أعلى اليمين', firstRow.length >= 2 && firstRow[0].x === Math.max(...firstRow.map((g) => g.x)), JSON.stringify(gridOrder));
check('شبكة: السطر الأول من اليمين لليسار', firstRow.every((g, i) => i === 0 || g.x < firstRow[i - 1].x), JSON.stringify(firstRow.map((g) => [g.name, g.x])));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(() => window.__pixexls.shell.ui.openSheet('smartLayout'));
await wait(300);
await page.screenshot({ path: '/tmp/e2e256-order.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
