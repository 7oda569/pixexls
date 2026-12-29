// Local edits (req. 20): change one region of a picture and leave the rest alone. The edit is stored
// on the layer, re-rendered every time, removable, and one undo away — never baked into the pixels.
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
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

// a flat grey picture: any change is measurable by sampling pixels
const setup = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400;
  const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 400, 400);
  store.addImageLayer(cv.toDataURL('image/png'), 400, 400, 'grey');
  const l = store.doc.layers[store.doc.layers.length - 1];
  store.updateLayer(l.id, { x: 40, y: 40 }, { commit: true });
  await new Promise((r) => setTimeout(r, 300));
  // select the left half of the picture in doc space
  store.selection.active = true;
  store.selection.mode = 'rect';
  store.selection.bounds = { x: 40, y: 40, w: 200, h: 400 };
  store.selection.points = [{ x: 40, y: 40 }, { x: 240, y: 40 }, { x: 240, y: 440 }, { x: 40, y: 440 }];
  store.selection.docW = store.doc.width; store.selection.docH = store.doc.height;
  store.selection.rev += 1;
  store.bus.emit('selection:changed');
  return { layerId: l.id, hasSelection: store.selection.active };
});
check('صورة رمادية + تحديد على نصها', setup.hasSelection === true, setup.layerId);

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('localEdit');
  await new Promise((r) => setTimeout(r, 700));
  const body = document.querySelector('.sheet-body');
  return {
    region: body.querySelector('#le-region')?.textContent?.trim() || '',
    sliders: body.querySelectorAll('[id^="le-"][type="range"], .slider input').length,
    hasApply: !!body.querySelector('#le-apply'),
    hasWhole: !!body.querySelector('#le-all')
  };
});
check('اللوحة بتفتح وبتقول الجزء المحدد', /منطقة محددة|Selected region/.test(panel.region) && panel.hasApply, panel.region.slice(0, 80));

const applied = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const body = document.querySelector('.sheet-body');
  const setSlider = (id, v) => { const el = body.querySelector(id); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  setSlider('#le-brightness', 70);
  setSlider('#le-feather', 0);
  body.querySelector('#le-apply').click();
  await new Promise((r) => setTimeout(r, 700));
  const layer = store.active;
  const edits = layer.localEdits || [];
  const state = body.querySelector('#le-state')?.textContent?.trim() || '';
  const count = body.querySelector('#le-count')?.textContent?.trim() || '';
  return { edits: edits.length, shape: edits[0]?.shape?.kind || '', brightness: edits[0]?.brightness, state, count };
});
check('التعديل اتطبق واتخزن على الطبقة', applied.edits === 1 && applied.shape === 'polygon' && applied.brightness === 70, JSON.stringify(applied).slice(0, 160));
check('واللوحة بتقول العدد', /1 تعديل|1 edit/.test(applied.count), applied.count);

// the proof: inside the region is brighter, outside is untouched
const pixels = await page.evaluate(async () => {
  const { layerBitmap } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const store = window.__pixexls.store;
  const bmp = layerBitmap(store.active);
  const g = bmp.getContext('2d');
  const sample = (x, y) => { const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data; return d[0]; };
  return { inside: sample(60, 200), outside: sample(340, 200), w: bmp.width, h: bmp.height };
});
check('جوه المنطقة اتفتّح', pixels.inside > 150, `${pixels.inside} (كان 128)`);
check('وبرّه المنطقة زي ما هو', Math.abs(pixels.outside - 128) <= 3, String(pixels.outside));

// undo removes it, and the list can remove it too
const removed = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { layerBitmap } = await import(new URL('js/engines/render-engine.js', location.href).href);
  store.undo();
  await new Promise((r) => setTimeout(r, 400));
  const afterUndo = (store.active.localEdits || []).length;
  const bmp = layerBitmap(store.active);
  const d = bmp.getContext('2d').getImageData(60, 200, 1, 1).data;
  return { afterUndo, insideAfterUndo: d[0] };
});
check('تراجع واحد بيشيل التعديل', removed.afterUndo === 0 && Math.abs(removed.insideAfterUndo - 128) <= 3, JSON.stringify(removed));

const whole = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  await window.__pixexls.shell.ui.openSheet('localEdit');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  body.querySelector('#le-all').click();
  const setSlider = (id, v) => { const el = body.querySelector(id); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  setSlider('#le-brightness', 45);
  body.querySelector('#le-apply').click();
  await new Promise((r) => setTimeout(r, 600));
  const layer = store.active;
  const edit = (layer.localEdits || [])[0];
  const { layerBitmap } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const bmp = layerBitmap(layer);
  const g = bmp.getContext('2d');
  const l = g.getImageData(20, 200, 1, 1).data[0];
  const r = g.getImageData(380, 200, 1, 1).data[0];
  // remove from the list, not by undo
  const listBtn = document.querySelector('.sheet-body #le-list [data-del]');
  const hadRow = !!listBtn;
  listBtn?.click();
  await new Promise((r) => setTimeout(r, 400));
  return { shape: edit?.shape?.kind, left: l, right: r, hadRow, afterRemove: (store.active.localEdits || []).length };
});
check('«الطبقة كلها» بتعدّل الجانبين', whole.shape === 'all' && whole.left === whole.right && whole.left !== 128, JSON.stringify(whole).slice(0, 120));
check('وشيل التعديل من القايمة شغال', whole.hadRow === true && whole.afterRemove === 0);

const noChange = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('localEdit');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  body.querySelector('#le-apply').click();
  await new Promise((r) => setTimeout(r, 300));
  return body.querySelector('#le-state')?.textContent?.trim() || '';
});
check('«مفيش تغيير» بتتقال بدل ما تضيف تعديل فاضي', /مفيش تغيير|No change/.test(noChange), noChange.slice(0, 80));

const fromMenu = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const image = [...document.querySelectorAll('[data-menu]')].find((b) => /صورة|Image/.test(b.textContent));
  image.click();
  await new Promise((r) => setTimeout(r, 200));
  const row = [...document.querySelectorAll('.menu-pop button, .menu-pop [data-mi]')].find((b) => /تعديل جزء/.test(b.textContent));
  const had = !!row;
  row?.click();
  await new Promise((r) => setTimeout(r, 700));
  return { had, title: document.querySelector('#sheet-title')?.textContent?.trim() || '' };
});
check('موجود في قائمة «صورة» وبيفتح', fromMenu.had && /تعديل جزء/.test(fromMenu.title), fromMenu.title);

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
