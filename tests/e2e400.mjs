// An adjustment layer limited to a selection: the correction lands inside it, the rest of the design
// keeps its exact pixels. Measured on the canvas pixels, before and after.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await page.reload({ waitUntil: 'load' });
await sleep(2500);
const out = await page.evaluate(async () => {
  const s = window.__pixexls.store, view = window.__pixexls.view;
  const px = (x, y) => { view.render(); const d = view.view.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  s.doc.width = 300; s.doc.height = 200;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 20, y: 20, w: 100, h: 100, fill: '#c81e1e' });   // left block
  s.addLayer('shape', { shape: 'rect', x: 180, y: 20, w: 100, h: 100, fill: '#c81e1e' });  // right block
  s.commit('fixture', { coalesce: false });
  const R = { leftBefore: px(60, 60), rightBefore: px(220, 60) };

  // Select only the left block, the way the UI does it.
  s.selection.begin('rect', { x: 10, y: 10 });
  s.selection.update({ x: 130, y: 130 });
  s.selection.finish();
  R.hasSelection = !!s.selection.path;

  // The panel button, pressed for real.
  s.setActiveLayer(s.doc.layers[0].id);
  s.setAdjust({ brightness: 70 });
  window.__pixexls.ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 600));
  const btn = document.querySelector('#adj-as-layer-sel');
  R.buttonExists = !!btn;
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 400));
  R.note = (document.querySelector('#adj-layer-note') || {}).textContent || '';
  const adj = s.doc.layers[s.doc.layers.length - 1];
  R.adj = { type: adj.type, name: adj.name, hasMask: !!(adj.mask && adj.mask.enabled) };
  R.leftAfter = px(60, 60);
  R.rightAfter = px(220, 60);

  // With no selection the button explains itself instead of doing nothing.
  s.selection.clear();
  s.setActiveLayer(s.doc.layers[0].id);
  window.__pixexls.ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 600));
  const before = s.doc.layers.length;
  document.querySelector('#adj-as-layer-sel')?.click();
  await new Promise((r) => setTimeout(r, 300));
  R.noSel = { added: s.doc.layers.length - before, note: (document.querySelector('#adj-layer-note') || {}).textContent || '' };
  return R;
});
check('a selection exists before the layer is made', out.hasSelection === true);
check('the adjustment layer carries a mask', out.adj.type === 'adjust' && out.adj.hasMask === true, JSON.stringify(out.adj));
check('the corrected area is brighter', out.leftAfter[0] > out.leftBefore[0] + 15 && out.leftAfter[1] > out.leftBefore[1] + 15, `left ${out.leftBefore.slice(0,3)} → ${out.leftAfter.slice(0,3)}`);
check('outside the selection the pixels are untouched', JSON.stringify(out.rightAfter) === JSON.stringify(out.rightBefore), `right ${out.rightBefore.slice(0,3)} → ${out.rightAfter.slice(0,3)}`);
check('the panel says what it made', /التحديد/.test(out.note), out.note.slice(0, 90));
check('with no selection it explains itself and adds nothing', out.noSel.added === 0 && /مفيش تحديد/.test(out.noSel.note), out.noSel.note.slice(0, 80));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
