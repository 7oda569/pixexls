// The histogram in the Levels panel (the "serious colour" claim, measured):
//  - it is drawn from the pixels of the active layer, and the numbers match the picture we built
//    (half black, half white = 50% / 50% clipped);
//  - the bars are drawn, not an empty canvas;
//  - moving the black point updates the readout with how much it crushes — while dragging.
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

// The engine, against a picture whose answer is known exactly: 40,000 pixels, half black half white.
const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/histogram.js', location.href).href);
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#000000'; x.fillRect(0, 0, 100, 200);
  x.fillStyle = '#ffffff'; x.fillRect(100, 0, 100, 200);
  const img = x.getImageData(0, 0, 200, 200);
  const h = m.histogramFromImageData(img);
  const crushDefault = m.crushWithLevels(h, { inBlack: 0, inWhite: 255 });
  const crushUp = m.crushWithLevels(h, { inBlack: 128, inWhite: 255 });
  return {
    pixels: h.pixels, shadows: h.clipped.shadows, highlights: h.clipped.highlights,
    mean: Math.round(h.mean), peak: h.peak, crushDefault, crushUp
  };
});
check('the histogram counts every opaque pixel', engine.pixels === 40000, `${engine.pixels} pixels`);
check('half black half white reads as 50% / 50% clipped', Math.abs(engine.shadows - 50) < 0.1 && Math.abs(engine.highlights - 50) < 0.1, `${engine.shadows}% / ${engine.highlights}%`);
check('the mean luma of that picture is 127', Math.abs(engine.mean - 127) <= 1, `${engine.mean}/255`);
check('default Levels crushes nothing', engine.crushDefault.shadows === 0 && engine.crushDefault.highlights === 0, JSON.stringify(engine.crushDefault));
check('raising the black point to 128 crushes the black half', engine.crushUp.shadows >= 49 && engine.crushUp.shadows <= 50, JSON.stringify(engine.crushUp));

// The panel: open it from the toolbar the way a person does, with that same picture as the active layer.
const panel = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 400; s.doc.height = 300;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#000000'; x.fillRect(0, 0, 100, 200);
  x.fillStyle = '#ffffff'; x.fillRect(100, 0, 100, 200);
  const l = s.addImageLayer(c.toDataURL('image/png'), 200, 200, 'نص/نص');
  s.commit('hist-fixture', { coalesce: false });
  s.setActiveLayer(l.id);
  await new Promise((r) => setTimeout(r, 400));
  const ui = window.__pixexls.ui;
  ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 600));
  const cv = document.querySelector('#hist-canvas');
  if (!cv) return { opened: false };
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let painted = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 10) painted++;
  return { opened: true, painted, note: (document.querySelector('#hist-note') || {}).textContent || '', crush: cv.dataset.crush };
});
check('the Levels panel draws a histogram', panel.opened && panel.painted > 500, `${panel.painted} painted pixels`);
check('the readout names the source and the clipping', /الطبقة النشطة/.test(panel.note) && /أسود صافي/.test(panel.note), panel.note.slice(0, 130));
check('the readout is measured from the picture, not from the screen', /50\.0%/.test(panel.note), (panel.note.match(/أسود صافي [\d.]+% · أبيض صافي [\d.]+%/) || [''])[0]);

// Drag the black point: the marker and the crush readout have to move with it.
const dragged = await page.evaluate(async () => {
  const before = document.querySelector('#hist-canvas').toDataURL().length + ':' + document.querySelector('#hist-canvas').dataset.crush;
  const beforeNote = document.querySelector('#hist-note').textContent;
  const inp = document.querySelector('#lv-inBlack');
  inp.value = '128';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const after = document.querySelector('#hist-canvas').toDataURL().length + ':' + document.querySelector('#hist-canvas').dataset.crush;
  const afterNote = document.querySelector('#hist-note').textContent;
  return { before, after, changed: before !== after, noteChanged: beforeNote !== afterNote, afterNote, crush: document.querySelector('#hist-canvas').dataset.crush };
});
check('dragging the black point moves the marker', dragged.changed, `${dragged.before} → ${dragged.after}`);
check('the crush readout follows the drag', dragged.noteChanged && Number(dragged.crush) >= 49, `crush ${dragged.crush} · ${dragged.afterNote.slice(-80)}`);

// And the adjustment itself still lands on the layer (non-destructive, unchanged by this work).
const applied = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active;
  return { onLayer: !!(l.adjust && l.adjust.levels && l.adjust.levels.inBlack === 128), layers: s.doc.layers.length };
});
check('the Levels value is stored on the layer, not baked into pixels', applied.onLayer && applied.layers === 1, JSON.stringify(applied));

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
