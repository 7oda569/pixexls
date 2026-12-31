// Bevel & emboss · pattern overlay · satin — measured on the layer's own pixels: they change the shape's
// inside, they never paint outside it, and turning them off brings the layer back exactly.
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
  const shot = () => { view.render(); const c = view.view.getContext('2d'); const d = c.getImageData(0, 0, 300, 200).data; let sum = 0, ink = 0, outside = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 8) { ink++; sum += d[i] + d[i + 1] + d[i + 2]; } } return { ink, sum }; };
  const snap = () => { view.render(); return view.view.getContext('2d').getImageData(0, 0, 300, 200).data.slice(); };
  const countDiff = (a) => { view.render(); const b = view.view.getContext('2d').getImageData(0, 0, 300, 200).data; let n = 0; for (let i = 0; i < b.length; i += 4) { if (a[i + 3] > 8 && Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n += 1; } return n; };
  const px = (x, y) => { view.render(); const d = view.view.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  s.doc.width = 300; s.doc.height = 200;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const l = s.addLayer('shape', { shape: 'rect', x: 60, y: 50, w: 180, h: 100, fill: '#7c3aed' });
  s.commit('f', { coalesce: false });
  const base = shot();
  const baseSnap = snap();
  const R = { base, steps: {} };
  for (const [kind, patch] of [
    ['bevel', { on: true, depth: 8, strength: 0.9 }],
    ['patternOverlay', { on: true, pattern: 'dots', scale: 12, color: '#ffffff', opacity: 0.8 }],
    ['satin', { on: true, color: '#000000', angle: 45, distance: 14, size: 20, opacity: 0.8 }]
  ]) {
    s.setLayerEffect(l.id, kind, patch);
    await new Promise((r) => setTimeout(r, 120));
    const after = shot();
    const visible = countDiff(baseSnap);
    R.steps[kind] = { after, visible, changed: after.sum !== base.sum };
    s.setLayerEffect(l.id, kind, { on: false });
    await new Promise((r) => setTimeout(r, 120));
    R.steps[kind].restored = shot().sum === base.sum;
  }
  // nothing painted outside the layer's box (a bevel/satin must stay inside its shape)
  s.setLayerEffect(l.id, 'bevel', { on: true, depth: 8, strength: 0.9 });
  await new Promise((r) => setTimeout(r, 120));
  R.outsideTopLeft = px(20, 20);
  R.outsideBottomRight = px(280, 180);
  s.setLayerEffect(l.id, 'bevel', { on: false });
  // the panel offers them
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  R.ui = {
    chips: [...document.querySelectorAll('[data-fx-toggle]')].map((b) => b.dataset.fxToggle),
    hasBevelDepth: !!document.querySelector('#fx-bevel-depth'),
    hasPatternKind: !!document.querySelector('#fx-pattern-kind'),
    hasSatin: !!document.querySelector('#fx-satin-distance')
  };
  return R;
});
check('bevel changes the layer and turning it off restores it', out.steps.bevel.changed && out.steps.bevel.restored && out.steps.bevel.visible > 800, `${out.steps.bevel.visible} px changed · sum ${out.base.sum} → ${out.steps.bevel.after.sum}`);
check('pattern overlay changes the layer and turning it off restores it', out.steps.patternOverlay.changed && out.steps.patternOverlay.restored && out.steps.patternOverlay.visible > 800, `${out.steps.patternOverlay.visible} px changed · sum ${out.steps.patternOverlay.after.sum}`);
check('satin changes the layer and turning it off restores it', out.steps.satin.changed && out.steps.satin.restored && out.steps.satin.visible > 800, `${out.steps.satin.visible} px changed · sum ${out.steps.satin.after.sum}`);
check('a bevel never paints outside the shape', out.outsideTopLeft[3] === 0 && out.outsideBottomRight[3] === 0, `${out.outsideTopLeft} · ${out.outsideBottomRight}`);
check('the panel offers all nine styles', ['shadow','stroke','glow','overlay','gradientOverlay','innerShadow','bevel','patternOverlay','satin'].every((k) => out.ui.chips.includes(k)), out.ui.chips.join(','));
check('and their controls are there', out.ui.hasBevelDepth && out.ui.hasPatternKind && out.ui.hasSatin);
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
