// Smart layout edge cases (req. 49): two layers, mixed sizes, a locked layer, and a group — the cases
// a user hits in the first five minutes, not just the tidy test fixture.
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

const build = (spec) => page.evaluate(async (spec) => {
  const { store, shell } = window.__pixexls;
  store.newDocument({ name: 'حواف', width: 1080, height: 1080, background: 'transparent' });
  const ids = [];
  for (const s of spec) {
    const l = store.addLayer('shape', { name: s.name, shape: 'rect' });
    store.updateLayer(l.id, { x: s.x, y: s.y, w: s.w, h: s.h, fill: '#4FD1C5', locked: !!s.locked }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice();
  store.bus.emit('selection:changed');
  await shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector(`#slx-modes [data-mode="${spec[0].mode || 'row'}"]`).click();
  document.querySelector('#slx-gap').value = '40';
  document.querySelector('#slx-pad').value = '40';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
  shell.ui.closeSheet?.();
  return ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return { name: l.name, x: l.x, y: l.y, w: l.w, h: l.h, locked: !!l.locked }; });
}, spec);

const two = await build([{ name: 'أ', x: 30, y: 30, w: 300, h: 200, mode: 'row' }, { name: 'ب', x: 400, y: 500, w: 300, h: 200 }]);
check('طبقتين صف: سطر أفقي', new Set(two.map((r) => r.y)).size === 1 && new Set(two.map((r) => r.x)).size === 2, JSON.stringify(two.map((r) => [r.name, r.x, r.y])));
check('طبقتين صف: مفيش تراكب', !(two[0].x < two[1].x + two[1].w && two[1].x < two[0].x + two[0].w), JSON.stringify(two.map((r) => [r.x, r.w])));

const mixed = await build([
  { name: 'صغير', x: 10, y: 10, w: 120, h: 120, mode: 'row' },
  { name: 'كبير', x: 10, y: 400, w: 900, h: 400 },
  { name: 'وسط', x: 500, y: 800, w: 300, h: 200 }
]);
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
let bad = 0;
for (let i = 0; i < mixed.length; i += 1) for (let j = i + 1; j < mixed.length; j += 1) if (overlap(mixed[i], mixed[j])) bad += 1;
check('مقاسات مختلفة: مفيش تراكب', bad === 0, JSON.stringify(mixed.map((r) => [r.name, r.x, r.w])));
check('مقاسات مختلفة: كله جوه اللوحة', mixed.every((r) => r.x >= 0 && r.x + r.w <= 1081 && r.y + r.h <= 1081), JSON.stringify(mixed.map((r) => [r.x + r.w, r.y + r.h])));

const locked = await build([
  { name: 'حر', x: 20, y: 20, w: 300, h: 200, mode: 'row' },
  { name: 'مقفول', x: 900, y: 900, w: 300, h: 200, locked: true }
]);
const lockedLayer = locked.find((r) => r.name === 'مقفول');
check('الطبقة المقفولة ما اتحركتش', lockedLayer.x === 900 && lockedLayer.y === 900, JSON.stringify(lockedLayer));

const gridMixed = await build([
  { name: 'أ', x: 10, y: 10, w: 500, h: 500, mode: 'grid' },
  { name: 'ب', x: 10, y: 10, w: 200, h: 100 },
  { name: 'ج', x: 10, y: 10, w: 300, h: 300 },
  { name: 'د', x: 10, y: 10, w: 400, h: 150 }
]);
let bad2 = 0;
for (let i = 0; i < gridMixed.length; i += 1) for (let j = i + 1; j < gridMixed.length; j += 1) if (overlap(gridMixed[i], gridMixed[j])) bad2 += 1;
check('شبكة بمقاسات مختلفة: مفيش تراكب', bad2 === 0, JSON.stringify(gridMixed.map((r) => [r.name, r.x, r.y, r.w, r.h])));
check('شبكة بمقاسات مختلفة: كله جوه اللوحة', gridMixed.every((r) => r.x >= 0 && r.x + r.w <= 1081 && r.y + r.h <= 1081), JSON.stringify(gridMixed.map((r) => [r.x + r.w, r.y + r.h])));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
