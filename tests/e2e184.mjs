// Canvas selection modifiers: shift-click adds/removes a layer from the multi-selection,
// a plain click clears it, and alt-click picks the layer underneath the active one.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile184-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

const setup = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const mk = (color, w, h) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    return cv.toDataURL('image/png');
  };
  const bottom = s.addImageLayer(mk('#3366ff', 260, 260), 260, 260, 'تحت');
  s.updateLayer(bottom.id, { x: 100, y: 120 }, { coalesce: false });
  const top = s.addImageLayer(mk('#ff6633', 140, 140), 140, 140, 'فوق');
  s.updateLayer(top.id, { x: 170, y: 170 }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 450));
  s.setTool('move');
  s.setMultiSelectMode(false);
  s.setActiveLayer(bottom.id);
  const v = s.view;
  const stage = document.querySelector('#stage') || document.querySelector('.stage');
  const r = stage.getBoundingClientRect();
  const toClient = (x, y) => ({ clientX: r.left + x * v.zoom + v.panX, clientY: r.top + y * v.zoom + v.panY });
  return {
    shared: toClient(200, 200),     // both layers
    onlyBottom: toClient(130, 150), // bottom only
    empty: toClient(950, 950),
    ids: { bottom: bottom.id, top: top.id }
  };
});

const click = async (pt, mods = {}) => {
  await page.mouse.move(pt.clientX, pt.clientY);
  for (const k of ['Shift', 'Alt']) {
    if (mods[k]) await page.keyboard.down(k);
  }
  await page.mouse.down();
  await page.mouse.up();
  for (const k of ['Shift', 'Alt']) {
    if (mods[k]) await page.keyboard.up(k);
  }
  await wait(220);
};
const state = () => page.evaluate(() => {
  const s = window.__pixexls.store;
  const name = (id) => (s.doc.layers.find((l) => l.id === id) || {}).name || null;
  return {
    active: s.active ? s.active.name : null,
    selected: (s.selectedLayerIds || []).map(name),
    multi: s.multiSelectMode === true,
    pos: s.doc.layers.map((l) => ({ name: l.name, x: Math.round(l.x), y: Math.round(l.y) }))
  };
});

// 1. shift-click on the shared area adds the top layer to the selection
await click(setup.shared, { Shift: true });
let st = await state();
check('Shift+ضغط بيضيف الطبقة للتحديد', st.multi === true && st.selected.length === 2 && st.selected.includes('فوق') && st.selected.includes('تحت'), st.selected.join('+') || 'فاضي');
check('والنشطة بقت اللي ضغطت عليها', st.active === 'فوق', String(st.active));

// 2. shift-click again removes it
await click(setup.shared, { Shift: true });
st = await state();
check('Shift+ضغط تاني بيشيلها من التحديد', st.selected.length === 1 && st.selected[0] === 'تحت', st.selected.join('+') || 'فاضي');

// 3. a plain click clears the multi-selection
await click(setup.shared, { Shift: true });
await click(setup.onlyBottom);
st = await state();
check('ضغطة عادية بتفضّي التحديد المتعدد', st.multi === false && st.selected.length === 0, `${st.multi} · ${st.selected.length}`);

// 4. alt-click on the shared area goes under the active layer
await page.evaluate((id) => window.__pixexls.store.setActiveLayer(id), setup.ids.top);
await wait(150);
await click(setup.shared, { Alt: true });
st = await state();
check('Alt+ضغط بيختار الطبقة اللي تحت النشطة', st.active === 'تحت', String(st.active));

// 5. alt-click when there is nothing underneath keeps the active layer
await page.evaluate((id) => window.__pixexls.store.setActiveLayer(id), setup.ids.bottom);
await wait(150);
await click(setup.onlyBottom, { Alt: true });
st = await state();
check('Alt+ضغط ومفيش تحتها حاجة — النشطة ما بتتغيرش', st.active === 'تحت', String(st.active));

// 6. dragging a multi-selection moves every selected layer by the same delta
await page.evaluate((ids) => {
  const s = window.__pixexls.store;
  s.setMultiSelectMode(true);
  s.selectedLayerIds = [ids.bottom, ids.top];
  s.setActiveLayer(ids.top);
}, setup.ids);
await wait(150);
const before = (await state()).pos;
await page.mouse.move(setup.shared.clientX, setup.shared.clientY);
await page.mouse.down();
await page.mouse.move(setup.shared.clientX + 40, setup.shared.clientY + 30, { steps: 6 });
await page.mouse.up();
await wait(300);
const after = (await state()).pos;
const delta = (name) => {
  const a = before.find((p) => p.name === name), b = after.find((p) => p.name === name);
  return { dx: b.x - a.x, dy: b.y - a.y };
};
const dTop = delta('فوق'), dBottom = delta('تحت');
check('سحب التحديد المتعدد بيحرّك الطبقتين مع بعض', Math.abs(dTop.dx - dBottom.dx) <= 1 && Math.abs(dTop.dy - dBottom.dy) <= 1 && Math.abs(dTop.dx) > 20, `فوق ${dTop.dx}/${dTop.dy} · تحت ${dBottom.dx}/${dBottom.dy}`);

// 7. the other selected layers get a visible dashed box on the canvas overlay
const outlines = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.setMultiSelectMode(true);
  s.selectedLayerIds = s.doc.layers.map((l) => l.id);
  s.setActiveLayer(s.doc.layers[0].id);
  const cv = document.querySelector('#overlay');
  if (!cv) return { found: false };
  const ctx = cv.getContext('2d');
  // count dashed stroke pixels: sample a row along the second layer's top edge
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let amber = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 190 && d[i + 1] > 130 && d[i + 1] < 200 && d[i + 2] < 130 && d[i + 3] > 40) amber += 1;
  }
  return { found: true, amber };
});
check('باقي التحديد بيبان على الكانفس بخط متقطع', outlines.found && outlines.amber > 200, JSON.stringify(outlines));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
