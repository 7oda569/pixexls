// A new filter is only real if it changes pixels. Chromatic aberration is applied through the
// filters panel with a real drag, and the canvas is compared before and after.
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
await page.evaluate(async () => { const m = await import(new URL('js/ui/first-run.js', document.baseURI).href); m.dismissFirstRun?.(); });
await new Promise(r => setTimeout(r, 300));

// A design with edges, so an aberration has something to split.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 600; s.doc.height = 600;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 120; layer.y = 120; layer.w = 360; layer.h = 360;
  layer.fill = '#e11d48'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
});
await new Promise(r => setTimeout(r, 600));

const sample = () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let sum = 0, n = 0, redMinusBlue = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    sum += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; n++;
    redMinusBlue += d[i] - d[i + 2];
  }
  return { n, avg: n ? sum / n : 0, rb: n ? redMinusBlue / n : 0 };
});
const before = await sample();
check('the design is on the canvas', before.n > 1000, JSON.stringify(before));

await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise(r => setTimeout(r, 800));
const slider = await page.evaluate(() => {
  const el = document.getElementById('fl-chroma');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { exists: true, onTop: !!hit && (hit === el || el.contains(hit)), w: Math.round(r.width) };
});
check('the chromatic slider is in the filters panel', !!slider && slider.onTop, JSON.stringify(slider));

// drag it to the right, like a person
const box = await page.evaluate(() => { const r = document.getElementById('fl-chroma').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
await page.mouse.move(box.x + 4, box.y);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.7, box.y, { steps: 8 });
await page.mouse.up();
await new Promise(r => setTimeout(r, 900));
const value = await page.evaluate(() => ({ slider: Number(document.getElementById('fl-chroma').value), stored: (window.__pixexls.store.active.filters || {}).chroma }));
check('the slider writes the value onto the layer', value.stored > 0, JSON.stringify(value));
const after = await sample();
const diff = Math.abs(after.avg - before.avg);
const rbShift = Math.abs(after.rb - before.rb);
check('the effect changes the pixels', diff > 0.5 || rbShift > 0.5, `avg ${before.avg.toFixed(2)}→${after.avg.toFixed(2)} · r-b ${before.rb.toFixed(2)}→${after.rb.toFixed(2)}`);

// and it must survive into the document (export reads the document, not the panel)
await page.evaluate(() => window.__pixexls.store.autosave.flush());
await new Promise(r => setTimeout(r, 1000));
const saved = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const rq = indexedDB.open('pixexls'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  const rows = await new Promise((res) => { const tx = db.transaction('projects', 'readonly').objectStore('projects').getAll(); tx.onsuccess = () => res(tx.result || []); tx.onerror = () => res([]); });
  let found = null;
  const walk = (v, depth) => {
    if (found != null || depth > 4 || !v || typeof v !== 'object') return;
    if (Array.isArray(v.layers)) { for (const l of v.layers) if (l.filters && l.filters.chroma) { found = l.filters.chroma; return; } }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  for (const r of rows) walk(r, 0);
  return { chroma: found };
});
check('the effect is stored in the saved document', saved.chroma > 0, JSON.stringify(saved));
// White text on transparency is the case the first implementation silently skipped.
const textCase = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const id = s.addLayer('text');
  const l = s.doc.layers.find((x) => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 240; l.w = 520; l.h = 140; l.fontSize = 120; l.color = '#ffffff';
  l.rev = (l.rev || 0) + 1;
  s.commit('text');
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const before = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  s.setFilters({ chroma: 100 });
  const after = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  return { same: before === after, chroma: (s.active.filters || {}).chroma };
});
check('the effect also changes a text layer on transparency', textCase.same === false && textCase.chroma === 100, JSON.stringify(textCase));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
