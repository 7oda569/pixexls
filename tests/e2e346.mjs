// Displacement is only real if it changes pixels. Driven through the filters panel with a real mouse
// drag, measured on a shape and on white text over transparency, and checked in the saved document.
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

await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 600; s.doc.height = 600;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 120; layer.y = 120; layer.w = 360; layer.h = 360;
  layer.fill = '#e11d48'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
});
await new Promise(r => setTimeout(r, 700));

// A pixel signature of the editor canvas, so a moved edge counts even when the average is unchanged.
const sig = () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const out = [];
  for (let y = 0; y < cv.height; y += 5) for (let x = 0; x < cv.width; x += 5) { const i = (y * cv.width + x) * 4; out.push(d[i], d[i + 1], d[i + 2], d[i + 3]); }
  return out;
});
const diffCount = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++; return n; };

const before = await sig();
check('the design is on the canvas', before.some((v, i) => i % 4 === 3 && v > 8), `${before.length / 4} samples`);

await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise(r => setTimeout(r, 900));
const slider = await page.evaluate(() => {
  const el = document.getElementById('fl-disp');
  if (!el) return { exists: false };
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { exists: true, onTop: !!hit && (hit === el || el.contains(hit)), w: Math.round(r.width), sameId: document.querySelectorAll('#fl-disp').length };
});
check('the displacement slider is in the filters panel and reachable', slider.exists && slider.onTop, JSON.stringify(slider));
check('its id is unique in the page', slider.sameId === 1, String(slider.sameId));

const box = await page.evaluate(() => { const r = document.getElementById('fl-disp').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
await page.mouse.move(box.x + 4, box.y);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.7, box.y, { steps: 8 });
await page.mouse.up();
await new Promise(r => setTimeout(r, 1000));
const value = await page.evaluate(() => ({ slider: Number(document.getElementById('fl-disp').value), stored: (window.__pixexls.store.active.filters || {}).disp }));
check('the slider writes the value onto the layer', value.stored > 0, JSON.stringify(value));
const after = await sig();
const changed = diffCount(before, after);
check('the wave moves the edges in the editor view', changed > 10, `${changed} of ${before.length / 4} samples changed`);

// The real measure: the document as it would be exported, counted pixel by pixel.
const shapeDiff = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const read = () => { const cv = flatten(s.doc, { opaque: true, scale: 1 }); return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; };
  s.setFilters({ disp: 0 }); const a = read();
  s.setFilters({ disp: 30 }); const b = read();
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
  return { changed: n, total: a.length / 4, disp: (s.active.filters || {}).disp };
});
check('30 on the slider changes the exported pixels', shapeDiff.changed > 300, `${shapeDiff.changed} of ${shapeDiff.total} pixels`);

await page.evaluate(() => window.__pixexls.store.autosave.flush());
await new Promise(r => setTimeout(r, 1100));
const saved = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const rq = indexedDB.open('pixexls'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  const rows = await new Promise((res) => { const tx = db.transaction('projects', 'readonly').objectStore('projects').getAll(); tx.onsuccess = () => res(tx.result || []); tx.onerror = () => res([]); });
  let found = null;
  const walk = (v, depth) => {
    if (found != null || depth > 4 || !v || typeof v !== 'object') return;
    if (Array.isArray(v.layers)) { for (const l of v.layers) if (l.filters && l.filters.disp) { found = l.filters.disp; return; } }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  for (const r of rows) walk(r, 0);
  return { disp: found };
});
check('the value is stored in the saved document', saved.disp > 0, JSON.stringify(saved));

// White text over transparency: it must move, not disappear and not smear into a blur.
const textCase = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.doc.background = 'color'; s.doc.backgroundColor = '#101827';
  s.commit('wipe');
  const id = s.addLayer('text');
  const l = s.doc.layers.find((x) => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 240; l.w = 520; l.h = 140; l.fontSize = 120; l.color = '#ffffff';
  l.rev = (l.rev || 0) + 1;
  s.commit('text');
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const count = (url) => new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, cv.width, cv.height).data;
      let solid = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) solid++;
      res(solid);
    };
    img.src = url;
  });
  s.setFilters({ disp: 0 });
  const a = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  s.setFilters({ disp: 100 });
  const b = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  const [ca, cb] = [await count(a), await count(b)];
  return { same: a === b, solidBefore: ca, solidAfter: cb, disp: (s.active.filters || {}).disp };
});
check('white text on transparency waves and keeps its body readable', textCase.same === false && textCase.solidBefore > 500 && textCase.solidAfter > textCase.solidBefore * 0.7,
  `white pixels ${textCase.solidBefore}→${textCase.solidAfter} · disp ${textCase.disp}`);

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
