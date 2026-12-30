// Item 18 in the interface: pressing «امسح» on a found element must actually remove its pixels from the
// design — proven by counting the element's colour in the flattened document before and after.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

const countColour = () => page.evaluate(async () => {
  const ex = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const doc = window.__pixexls.store.doc;
  const c = ex.flatten(doc, { scale: 1, opaque: true });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let red = 0, blue = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i] - 225) < 30 && Math.abs(d[i + 1] - 29) < 30 && Math.abs(d[i + 2] - 72) < 30) red++;
    if (Math.abs(d[i] - 37) < 30 && Math.abs(d[i + 1] - 99) < 30 && Math.abs(d[i + 2] - 235) < 30) blue++;
  }
  return { red, blue, layers: doc.layers.length };
});

await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (x, y, w, h, fill) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h, fill, shape: 'rect', rev: (l.rev || 0) + 1 });
  };
  mk(60, 60, 240, 160, '#e11d48');
  mk(420, 300, 120, 240, '#2563eb');
  s.commit('setup');
  window.__pixexls.ui.openSheet('elements');
});
await new Promise(r => setTimeout(r, 1800));

const before = await countColour();
check('the red block is on the canvas to begin with', before.red > 30000, JSON.stringify(before));

// find the row for the red block and press its remove button the way a finger would
const pressed = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#el-list [data-element]')];
  const red = rows.find((r) => /e11d48/i.test(r.textContent));
  if (!red) return 'no red row';
  const btn = red.querySelector('[data-del]');
  if (!btn) return 'no button';
  const r = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || (hit.id !== btn.id && !btn.contains(hit))) return 'blocked by ' + (hit ? hit.id || hit.className : 'nothing');
  hit.click();
  return 'ok';
});
check('the remove button is pressable by its own hit-test', pressed === 'ok', pressed);

await new Promise(r => setTimeout(r, 4000));
const after = await countColour();
const status = await page.evaluate(() => document.querySelector('#el-status')?.innerText.trim() || '');
console.log('status:', status);
console.log('after:', JSON.stringify(after));

// A few anti-aliased edge pixels can survive; under 1% of the original counts as gone.
check('the red block is gone from the design', after.red < before.red * 0.01, `${before.red} -> ${after.red}`);
check('the blue block is untouched', Math.abs(after.blue - before.blue) < before.blue * 0.02, `${before.blue} → ${after.blue}`);
check('a corrected layer was added', after.layers === before.layers + 1, `${before.layers} → ${after.layers}`);
check('the panel reports what it removed', /اتشال|removed/.test(status), status);

// undo must bring the original artwork back
const undoInfo = await page.evaluate(() => { const s = window.__pixexls.store; const before = s.doc.layers.length; const ok = s.undo(); s.bus.emit('doc:changed', s.doc); return { ok, before, after: s.doc.layers.length, depth: s.history?.undoStack?.length ?? null }; });
console.log('undo:', JSON.stringify(undoInfo));
await new Promise(r => setTimeout(r, 800));
const undone = await countColour();
console.log('undone:', JSON.stringify(undone));
check('undo restores the removed element', undone.red > 30000 && undone.layers === before.layers, `${after.red} -> ${undone.red}, layers ${after.layers} -> ${undone.layers}`);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
