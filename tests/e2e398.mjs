// Adjustment layers: a layer that corrects everything below it, without touching those layers' pixels.
// Measured on the canvas pixels and on the document's own data, not on what the panel says.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

const out = await page.evaluate(async () => {
  const s = window.__pixexls.store, view = window.__pixexls.view;
  const R = {};
  const sample = () => {
    view.render();
    const c = view.view;
    const d = c.getContext('2d').getImageData(60, 60, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  };
  s.doc.width = 200; s.doc.height = 200;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const base = s.addLayer('shape', { shape: 'rect', x: 40, y: 40, w: 120, h: 120, fill: '#c81e1e' });
  s.commit('fixture', { coalesce: false });
  const before = sample();
  const opsBefore = JSON.stringify(base.ops || []);
  const revBefore = base.rev;

  // The adjustment layer, added the way the panel adds it.
  const adj = s.addAdjustmentLayer({ brightness: 60 });
  const after = sample();
  R.layer = { type: adj.type, name: adj.name, adjust: adj.adjust, count: s.doc.layers.length };
  R.before = before; R.after = after;
  R.baseUntouched = JSON.stringify(base.ops || []) === opsBefore && base.rev === revBefore;

  // Hiding it must bring the design back exactly; deleting it must too.
  adj.visible = false; s.commit('hide', { coalesce: false });
  const hidden = sample();
  adj.visible = true; s.commit('show', { coalesce: false });
  const shown = sample();
  R.hidden = hidden; R.shown = shown;

  // Its opacity mixes the correction in, like any layer.
  adj.opacity = 0.5; s.commit('opacity', { coalesce: false });
  const half = sample();
  adj.opacity = 1; s.commit('opacity1', { coalesce: false });
  R.half = half;

  // Survives a save/load round trip with its values intact.
  const json = JSON.stringify(s.doc);
  const back = JSON.parse(json);
  const kept = (back.layers || []).find((l) => l.type === 'adjust');
  R.roundTrip = kept ? { adjust: kept.adjust, opacity: kept.opacity } : null;

  // And the panel button really makes one.
  s.setActiveLayer(base.id);
  s.setAdjust({ contrast: 25 });
  window.__pixexls.ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 500));
  const btn = document.querySelector('#adj-as-layer');
  const n0 = s.doc.layers.length;
  btn?.click();
  await new Promise((r) => setTimeout(r, 300));
  R.panelButton = { exists: !!btn, added: s.doc.layers.length - n0, note: (document.querySelector('#adj-layer-note') || {}).textContent || '' };
  return R;
});

check('an adjustment layer is created as its own layer type', out.layer.type === 'adjust' && out.layer.count === 2, JSON.stringify(out.layer));
check('the pixels below it change', out.after[0] > out.before[0] + 10 && out.after[1] > out.before[1] + 10, `before ${out.before.slice(0,3)} → after ${out.after.slice(0,3)}`);
check('the layer underneath keeps its own pixels and history', out.baseUntouched === true, `base ops unchanged ${out.baseUntouched}`);
check('hiding the adjustment brings the design back exactly', JSON.stringify(out.hidden) === JSON.stringify(out.before), `${out.hidden.slice(0,3)} vs ${out.before.slice(0,3)}`);
check('showing it again restores the correction', JSON.stringify(out.shown) === JSON.stringify(out.after));
check('its opacity mixes the correction in', out.half[0] > out.before[0] && out.half[0] < out.after[0], `half ${out.half.slice(0,3)} between ${out.before[0]} and ${out.after[0]}`);
check('it survives save and load with its values', out.roundTrip && out.roundTrip.adjust && out.roundTrip.adjust.brightness === 60, JSON.stringify(out.roundTrip));
check('the panel button makes one, and says so', out.panelButton.exists && out.panelButton.added === 1 && /اتعملت/.test(out.panelButton.note), out.panelButton.note.slice(0, 80));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
