// The brush must survive the finger lifting. Real touch only (PointerEvent is not trusted by the
// canvas handlers, and a synthetic one never painted). Ends are stated: from the touchstart the page
// receives, to the ink counted in the LAYER's own bitmap after the touch ends.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const client = await page.target().createCDPSession();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const box = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // A fresh document: its first layer is the raster layer the brush paints on.
  s.newDocument({ name: 'brush test', width: 600, height: 600, background: '#ffffff' });
  s.setTool('brush');
  s.toolSettings.brush.color = '#ff0000';
  s.toolSettings.brush.size = 24;
  // Count every pointer event the canvas actually receives.
  window.__ev = { down: 0, up: 0, cancel: 0, move: 0 };
  const stage = document.querySelector('.stage');
  for (const [k, n] of [['pointerdown', 'down'], ['pointerup', 'up'], ['pointercancel', 'cancel'], ['pointermove', 'move']]) {
    stage.addEventListener(k, () => { window.__ev[n]++; }, true);
  }
  await new Promise((r) => setTimeout(r, 400));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});

// Ink in the active layer's own bitmap (not the screen).
const layerInk = () => page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active || s.doc.layers[0];
  const src = l && (l._canvas || l.canvas || l.bitmap || (l.image && l.image.width ? (() => { const c = document.createElement('canvas'); c.width = l.image.width; c.height = l.image.height; c.getContext('2d').putImageData(l.image, 0, 0); return c; })() : null));
  if (!src) return { ink: null, why: 'no bitmap on the layer', keys: l ? Object.keys(l).slice(0, 14) : [] };
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let red = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++;
  return { ink: red };
});
const viewInk = () => page.evaluate(() => {
  const c = document.getElementById('view');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let red = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++;
  return red;
});

const before = await layerInk();
check('the layer bitmap is reachable', before.ink !== null, before.ink !== null ? `red ${before.ink}` : JSON.stringify(before));

// A real touch stroke.
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x - 60, y: box.y, id: 1 }] });
for (let i = 1; i <= 10; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 60 + i * 12, y: box.y + Math.sin(i) * 10, id: 1 }] });
  await new Promise((r) => setTimeout(r, 25));
}
const midView = await viewInk();
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 700));

const ev = await page.evaluate(() => window.__ev);
const afterLayer = await layerInk();
const afterView = await viewInk();
check('the touch reached the canvas', ev.down >= 1 && ev.move >= 5, JSON.stringify(ev));
check('no pointercancel on the stroke', ev.cancel === 0, `cancel ${ev.cancel}`);
check('the stroke was visible while dragging', midView > 200, `screen red ${midView}`);
check('the ink is in the layer after the finger lifts', afterLayer.ink > before.ink + 200, `layer red ${before.ink} -> ${afterLayer.ink}`);
check('the stroke is still on screen after the lift', afterView > 200, `screen red ${afterView}`);

// A full repaint must not lose it.
await page.evaluate(() => { window.__pixexls.store.bus.emit('doc:changed', window.__pixexls.store.doc); window.__pixexls.view.requestRender?.(); });
await new Promise((r) => setTimeout(r, 600));
const afterRepaint = await viewInk();
check('the stroke survives a full repaint', afterRepaint > 200, `screen red ${afterRepaint}`);
// Scenario 2 — the way a person actually works: paint on top of a photo layer.
const box2 = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  x.fillStyle = '#334155'; x.fillRect(0, 0, 600, 600);
  const layer = s.addImageLayer(c.toDataURL('image/png'), 600, 600, 'photo');
  if (layer) s.selectLayer ? s.selectLayer(layer.id) : (s.active = layer);
  s.setTool('brush');
  await new Promise((r) => setTimeout(r, 500));
  const r = document.querySelector('.stage').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2 + 40) };
});
const before2 = await viewInk();
await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box2.x - 50, y: box2.y, id: 2 }] });
for (let i = 1; i <= 10; i++) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box2.x - 50 + i * 10, y: box2.y + i, id: 2 }] });
  await new Promise((r) => setTimeout(r, 25));
}
const mid2 = await viewInk();
await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise((r) => setTimeout(r, 700));
const after2 = await viewInk();
const layer2 = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active;
  return { type: l && l.type, name: l && l.name };
});
check('on a photo layer: the stroke shows while dragging', mid2 > before2 + 200, `${before2} -> ${mid2}`);
check('on a photo layer: the stroke survives the lift', after2 > before2 + 200, `${before2} -> ${after2} (active: ${JSON.stringify(layer2)})`);
check('no page errors (photo layer)', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
