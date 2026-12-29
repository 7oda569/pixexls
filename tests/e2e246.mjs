// Smart Layout (req. 49): the panel arranges the selection, remembers the arrangement, and replays it
// when the artboard changes size — and one undo puts everything back.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const ids = [];
  const boxes = [[40, 60, 220, 140], [600, 420, 300, 180], [900, 120, 160, 160], [200, 700, 260, 120]];
  for (const [x, y, w, h] of boxes) {
    const l = store.addLayer('shape', { name: 'sl', shape: 'rect' });
    store.updateLayer(l.id, { x, y, w, h, fill: '#4FD1C5' }, { label: 'setup', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  return { ids, count: store.doc.layers.length, docW: store.doc.width, docH: store.doc.height };
});
check('٤ طبقات اتحطت واتختارت', setup.ids.length === 4, `${setup.count} طبقة · لوحة ${setup.docW}×${setup.docH}`);

await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#slx-modes [data-mode="grid"]').click();
  document.querySelector('#slx-gap').value = '32';
  document.querySelector('#slx-pad').value = '48';
  document.querySelector('#slx-cols').value = '2';
});
await wait(200);
const panel = await page.evaluate(() => ({
  open: !document.querySelector('#sheet')?.hidden,
  title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
  modes: document.querySelectorAll('#slx-modes [data-mode]').length,
  status: document.querySelector('#slx-status')?.textContent?.trim() || ''
}));
check('اللوحة فتحت وعندها ٤ أوضاع', panel.open && panel.modes === 4 && panel.title.includes('تخطيط'), JSON.stringify(panel));

const before = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => [l.id, l.x, l.y]));
await page.click('#slx-apply');
await wait(300);
const applied = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const ls = store.selectionIds().map((id) => store.doc.layers.find((l) => l.id === id));
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let bad = 0;
  for (let i = 0; i < ls.length; i += 1) for (let j = i + 1; j < ls.length; j += 1) if (overlap(ls[i], ls[j])) bad += 1;
  return { bad, boxes: ls.map((l) => [l.x, l.y, l.w, l.h]), layout: store.doc.smartLayout, status: document.querySelector('#slx-status')?.textContent?.trim() || '' };
});
check('مفيش تراكب بعد الترتيب', applied.bad === 0, JSON.stringify(applied.boxes));
check('التخطيط اتخزن على المستند', !!applied.layout && applied.layout.mode === 'grid' && applied.layout.ids.length === 4, JSON.stringify(applied.layout && { mode: applied.layout.mode, gap: applied.layout.gap, padding: applied.layout.padding }));
check('اللوحة قالت النتيجة', /اتظبطت|بره اللوحة/.test(applied.status), applied.status);

const undo = await page.evaluate((b) => {
  const { store } = window.__pixexls;
  store.undo();
  const now = store.doc.layers.map((l) => [l.id, l.x, l.y]);
  const same = b.every((row, i) => now[i] && now[i][0] === row[0] && now[i][1] === row[1] && now[i][2] === row[2]);
  store.redo();
  return { same, after: store.doc.layers.map((l) => [l.id, l.x, l.y]) };
}, before);
check('تراجع واحد رجّع المكان', undo.same, JSON.stringify(undo.after.slice(0, 2)));

const resized = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.resizeCanvas(620, 900);
  const ls = store.selectionIds().map((id) => store.doc.layers.find((l) => l.id === id));
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let bad = 0;
  for (let i = 0; i < ls.length; i += 1) for (let j = i + 1; j < ls.length; j += 1) if (overlap(ls[i], ls[j])) bad += 1;
  return { bad, docW: store.doc.width, boxes: ls.map((l) => [l.x, l.y, l.w, l.h]) };
});
check('بعد تصغير اللوحة التخطيط اتعاد', resized.bad === 0 && resized.docW === 620, `${resized.docW} · ${JSON.stringify(resized.boxes)}`);

const narrow = resized.boxes.every(([x, , w]) => x + w <= 620 + 1);
check('كله جوه اللوحة الجديدة', narrow, JSON.stringify(resized.boxes));

await page.evaluate(() => window.__pixexls.shell.ui.openSheet('smartLayout'));
await wait(400);
await page.screenshot({ path: '/tmp/e2e246-panel.png' });
await page.evaluate(() => window.__pixexls.shell.ui.closeSheet?.());
await wait(200);
await page.screenshot({ path: '/tmp/e2e246-smart-layout.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
