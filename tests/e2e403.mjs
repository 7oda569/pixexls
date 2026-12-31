// A mask from the selection on any layer, from the layers panel: what is outside the selection goes,
// the layer's own pixels stay, and with no selection the button says so instead of doing nothing.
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
  const l = s.addLayer('shape', { shape: 'rect', x: 20, y: 20, w: 260, h: 160, fill: '#c81e1e' });
  s.commit('f', { coalesce: false });
  const R = { before: { left: px(60, 100), right: px(220, 100) } };
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  R.hasButton = !!document.querySelector('#layer-mask-sel');
  s.selection.clear();   // start from a known state: no selection at all
  // no selection yet: the button must explain itself
  document.querySelector('#layer-mask-sel')?.click();
  await new Promise((r) => setTimeout(r, 300));
  R.noSel = { masks: (s.doc.layers[0].mask && s.doc.layers[0].mask.ops.length) || 0, note: (document.querySelector('#layer-mask-note') || {}).textContent || '' };
  // now select the left half and press it again
  s.selection.begin('rect', { x: 10, y: 10 }); s.selection.update({ x: 130, y: 190 }); s.selection.finish();
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  document.querySelector('#layer-mask-sel')?.click();
  await new Promise((r) => setTimeout(r, 400));
  R.after = { left: px(60, 100), right: px(220, 100) };
  R.mask = { ops: (s.doc.layers[0].mask && s.doc.layers[0].mask.ops.length) || 0, enabled: !!(s.doc.layers[0].mask && s.doc.layers[0].mask.enabled) };
  R.note = ((document.querySelector('#layer-mask-note') || {}).textContent || '') + ' ' + ((document.querySelector('.toast, #toast') || {}).textContent || '');
  return R;
});
check('the layers panel offers "mask from selection"', out.hasButton === true);
check('with no selection it explains itself and adds no mask', out.noSel.masks === 0 && /مفيش تحديد/.test(out.noSel.note), out.noSel.note.slice(0, 70));
check('the layer looks the same before the mask', out.before.left[0] > 180 && out.before.right[0] > 180, `${out.before.left.slice(0,3)} · ${out.before.right.slice(0,3)}`);
check('after masking, what is outside the selection is gone', out.after.right[3] < 10, `right ${out.after.right}`);
check('and inside the selection it is untouched', out.after.left[0] === out.before.left[0] && out.after.left[3] === 255, `left ${out.after.left.slice(0,3)}`);
check('the layer carries a real mask', out.mask.ops >= 1 && out.mask.enabled === true, JSON.stringify(out.mask));
check('the panel says what it did', /اتعمل ماسك/.test(out.note), out.note.slice(0, 70));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
