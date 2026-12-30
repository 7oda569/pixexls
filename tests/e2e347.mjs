// Animated grain lives in the timeline, not the filters panel: it must be set from the timeline,
// painted per frame, and two frames must not share the same grain pattern.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));

// a design with a flat area, so grain has something to speckle
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 300; s.doc.height = 300; s.doc.background = 'color'; s.doc.backgroundColor = '#20242c';
  const id = s.addLayer('shape');
  const l = s.doc.layers.find((x) => x.id === (id && id.id ? id.id : id)) || s.active;
  l.x = 60; l.y = 60; l.w = 180; l.h = 180; l.fill = '#e11d48'; l.shape = 'rect'; l.rev = (l.rev || 0) + 1;
  s.commit('shape');
  s.saveCurrentFrame();
  s.addFrame();
});
await new Promise(r => setTimeout(r, 700));

const opened = await page.evaluate(() => window.__pixexls.shell.openTimeline());
await new Promise(r => setTimeout(r, 900));
check('the timeline opens', opened === true, String(opened));

const slider = await page.evaluate(() => {
  const el = document.getElementById('tl-grain');
  if (!el) return { exists: false };
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { exists: true, onTop: !!hit && (hit === el || el.contains(hit)), count: document.querySelectorAll('#tl-grain').length, w: Math.round(r.width) };
});
check('the animated-grain slider is in the timeline and reachable', slider.exists && slider.onTop, JSON.stringify(slider));
check('its id is unique in the page', slider.count === 1, String(slider.count));

const box = await page.evaluate(() => { const r = document.getElementById('tl-grain').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
await page.mouse.move(box.x + 3, box.y);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.8, box.y, { steps: 8 });
await page.mouse.up();
await new Promise(r => setTimeout(r, 700));
const value = await page.evaluate(() => ({ slider: Number(document.getElementById('tl-grain').value), doc: Number(window.__pixexls.store.doc.fxGrain) || 0, label: (document.getElementById('tl-grain-val') || {}).textContent }));
check('the slider writes the value onto the document', value.doc > 0 && value.slider === value.doc, JSON.stringify(value));

// two different frames must get two different grain patterns; the same frame twice must match
const seeds = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/grain-engine.js', document.baseURI).href);
  const { makeCanvas } = await import(new URL('js/engines/canvas-factory.js', document.baseURI).href);
  const paint = (seed) => {
    const cv = makeCanvas(60, 60);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 60, 60);
    m.paintGrain(ctx, 60, 60, 80, seed);
    return Array.from(ctx.getImageData(0, 0, 60, 60).data);
  };
  const a = paint(m.grainSeed(0, 0));
  const b = paint(m.grainSeed(1, 0));
  const a2 = paint(m.grainSeed(0, 0));
  const changed = (x, y) => { let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i]) n++; return n; };
  return { frameDiff: changed(a, b), repeatable: changed(a, a2), total: a.length / 4 };
});
check('two frames get different grain', seeds.frameDiff > seeds.total * 0.5, `${seeds.frameDiff} of ${seeds.total} pixels`);
check('the same seed paints the same grain (preview matches export)', seeds.repeatable === 0, String(seeds.repeatable));

// the export path really paints it: same document, grain off vs on, through the GIF exporter
const exported = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { exportFramesGif } = await import(new URL('js/engines/gif-engine.js', document.baseURI).href);
  s.doc.fxGrain = 0;
  const off = await exportFramesGif(s, { scale: 0.5 });
  s.doc.fxGrain = 70;
  const on = await exportFramesGif(s, { scale: 0.5 });
  const bytes = async (r) => (r && r.ok ? new Uint8Array(await r.blob.arrayBuffer()) : null);
  const a = await bytes(off); const b = await bytes(on);
  let same = a && b && a.length === b.length;
  if (same) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { same = false; break; }
  return { offOk: !!(off && off.ok), onOk: !!(on && on.ok), offBytes: a ? a.length : 0, onBytes: b ? b.length : 0, same };
});
check('the GIF export still succeeds with grain on', exported.onOk === true, JSON.stringify(exported));
check('grain changes the exported file', exported.same === false, `${exported.offBytes} → ${exported.onBytes} bytes`);

// and it survives a save
await page.evaluate(() => window.__pixexls.store.autosave.flush());
await new Promise(r => setTimeout(r, 1000));
const saved = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const rq = indexedDB.open('pixexls'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  const rows = await new Promise((res) => { const tx = db.transaction('projects', 'readonly').objectStore('projects').getAll(); tx.onsuccess = () => res(tx.result || []); tx.onerror = () => res([]); });
  let found = 0;
  const walk = (v, depth) => {
    if (found || depth > 4 || !v || typeof v !== 'object') return;
    if (typeof v.fxGrain === 'number' && v.fxGrain > 0) { found = v.fxGrain; return; }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  for (const r of rows) walk(r, 0);
  return { fxGrain: found };
});
check('the grain setting is stored in the saved document', saved.fxGrain > 0, JSON.stringify(saved));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
