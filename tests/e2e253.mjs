// Smart layout, all three modes (req. 49). The reviewer's numbers: 3 shapes 648×270 on 1080×1080,
// gap 40, padding 40. A row must be horizontal, a column vertical, a grid must have more than one
// column — and the same on a big selection (11 layers). Order follows the layers panel, one undo
// restores everything.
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

const setup = async (count, w, h) => page.evaluate(({ count, w, h }) => {
  const { store } = window.__pixexls;
  store.newDocument({ name: 'اختبار', width: 1080, height: 1080, background: 'transparent' });
  const ids = [];
  const colors = ['#ff3b30', '#34c759', '#0a84ff', '#ffd60a', '#bf5af2', '#ff9f0a', '#64d2ff', '#ff375f', '#30d158', '#5e5ce6', '#ac8e68'];
  for (let i = 0; i < count; i += 1) {
    const l = store.addLayer('shape', { name: `شكل ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 30, y: 40 + i * 40, w, h, fill: colors[i % colors.length] }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  return ids;
}, { count, w, h });

const arrange = async (mode, gap, pad) => page.evaluate(async ({ mode, gap, pad }) => {
  const { shell } = window.__pixexls;
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector(`#slx-modes [data-mode="${mode}"]`).click();
  document.querySelector('#slx-gap').value = String(gap);
  document.querySelector('#slx-pad').value = String(pad);
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  const { store } = window.__pixexls;
  const ls = store.selectionIds().map((id) => store.doc.layers.find((l) => l.id === id));
  return {
    boxes: ls.map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h, fill: l.fill })),
    status: document.querySelector('#slx-status')?.textContent?.trim() || '',
    right: Math.max(...ls.map((l) => l.x + l.w)),
    bottom: Math.max(...ls.map((l) => l.y + l.h)),
    left: Math.min(...ls.map((l) => l.x)),
    top: Math.min(...ls.map((l) => l.y))
  };
}, { mode, gap, pad });

const uniq = (arr) => new Set(arr.map((v) => Math.round(v))).size;

// ---- the reviewer's case: 3 shapes 648×270, canvas 1080×1080, gap 40, padding 40 ----
await setup(3, 648, 270);
const row = await arrange('row', 40, 40);
check('صف: سطر أفقي واحد (y ثابت، x متغيّر)', uniq(row.boxes.map((b) => b.y)) === 1 && uniq(row.boxes.map((b) => b.x)) === 3, JSON.stringify(row.boxes.map((b) => [b.x, b.y])));
check('صف: كله جوه اللوحة', row.right <= 1081 && row.bottom <= 1081 && row.left >= 0, `${Math.round(row.left)}..${Math.round(row.right)}`);
check('صف: اللوحة قالت إنه اتصغّر', /اتصغّرت|اتظبطت/.test(row.status), row.status.slice(0, 60));

await setup(3, 648, 270);
const col = await arrange('column', 40, 40);
check('عمود: عامود واحد (x ثابت، y متغيّر)', uniq(col.boxes.map((b) => b.x)) === 1 && uniq(col.boxes.map((b) => b.y)) === 3, JSON.stringify(col.boxes.map((b) => [b.x, b.y])));
check('عمود: كله جوه اللوحة', col.right <= 1081 && col.bottom <= 1081, `${Math.round(col.right)}/${Math.round(col.bottom)}`);

await setup(3, 648, 270);
const grid = await arrange('grid', 40, 40);
check('شبكة: أكتر من عمود', uniq(grid.boxes.map((b) => b.x)) >= 2, JSON.stringify(grid.boxes.map((b) => [b.x, b.y])));
check('شبكة: أكتر من سطر', uniq(grid.boxes.map((b) => b.y)) >= 2, JSON.stringify(grid.boxes.map((b) => b.y)));
check('شبكة: كله جوه اللوحة', grid.right <= 1081 && grid.bottom <= 1081, `${Math.round(grid.right)}/${Math.round(grid.bottom)}`);

// ---- the big case: 11 layers ----
await setup(11, 648, 200);
const bigRow = await arrange('row', 40, 40);
check('١١ طبقة صف: سطر واحد أفقي', uniq(bigRow.boxes.map((b) => b.y)) === 1 && uniq(bigRow.boxes.map((b) => b.x)) === 11, `${uniq(bigRow.boxes.map((b) => b.y))} سطر · ${uniq(bigRow.boxes.map((b) => b.x))} x`);
check('١١ طبقة صف: كله جوه اللوحة', bigRow.right <= 1081 && bigRow.left >= 0, `${Math.round(bigRow.left)}..${Math.round(bigRow.right)}`);

await setup(11, 648, 200);
const bigGrid = await arrange('grid', 40, 40);
check('١١ طبقة شبكة: أعمدة وأسطر', uniq(bigGrid.boxes.map((b) => b.x)) >= 3 && uniq(bigGrid.boxes.map((b) => b.y)) >= 2, `${uniq(bigGrid.boxes.map((b) => b.x))}×${uniq(bigGrid.boxes.map((b) => b.y))}`);
check('١١ طبقة شبكة: كله جوه اللوحة', bigGrid.right <= 1081 && bigGrid.bottom <= 1081, `${Math.round(bigGrid.right)}/${Math.round(bigGrid.bottom)}`);

// ---- order: the top layer in the panel must be the rightmost item, checked by colour ----
await setup(3, 300, 200);
const ordered = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  // Panel order is top-first: the top card is the last layer in doc.layers.
  const topId = store.doc.layers.filter((l) => store.selectedLayerIds.includes(l.id)).at(-1).id;
  const preArrange = store.doc.layers.map((l) => [l.id, l.x, l.y, l.w, l.h]);
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#slx-modes [data-mode="row"]').click();
  document.querySelector('#slx-gap').value = '40';
  document.querySelector('#slx-pad').value = '40';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  const ls = store.selectionIds().map((id) => store.doc.layers.find((l) => l.id === id));
  const rightmost = ls.slice().sort((a, b) => (b.x + b.w) - (a.x + a.w))[0];
  return { topFill: store.doc.layers.find((l) => l.id === topId)?.fill, rightFill: rightmost.fill, fills: ls.map((l) => [l.fill, l.x]), preArrange };
});
check('الترتيب: أعلى طبقة في اللوحة = أقصى اليمين', ordered.topFill === ordered.rightFill, JSON.stringify(ordered.fills));

// ---- one undo restores everything ----
const undo = await page.evaluate((pre) => {
  const { store } = window.__pixexls;
  const arranged = store.doc.layers.map((l) => [l.id, l.x, l.y, l.w, l.h]);
  store.undo();
  const after = store.doc.layers.map((l) => [l.id, l.x, l.y, l.w, l.h]);
  const restored = after.every((row, i) => pre[i] && row.every((v, k) => v === pre[i][k]));
  const moved = JSON.stringify(arranged) !== JSON.stringify(after);
  store.redo();
  return { restored, moved };
}, ordered.preArrange);
check('تراجع واحد بيرجّع المكان والمقاس', undo.restored && undo.moved, JSON.stringify(undo));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(async () => { window.__pixexls.shell.ui.openSheet('smartLayout'); });
await wait(300);
await page.screenshot({ path: '/tmp/e2e253-modes.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
