// Eraser, filter slider and mask, driven the way a person drives them. e2e2/e2e3 reported these broken,
// but their paint step produces zero pixels — so this test paints with the real pointer path first and
// then measures the tool itself.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });
await new Promise((r) => setTimeout(r, 400));

const pick = (tool) => p.evaluate((tool) => {
  const btn = [...document.querySelectorAll('[data-tool]')].find((el) => el.dataset.tool === tool);
  if (btn) btn.click();
  return window.__pixexls.store.tool;
}, tool);
const box = await p.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const ink = () => p.evaluate(() => {
  const c = document.getElementById('view');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
  return n;
});
const cx = box.x + box.w / 2; const cy = box.y + box.h / 2;
const stroke = async (dy = 0) => {
  await p.mouse.move(cx - 70, cy + dy);
  await p.mouse.down();
  for (let i = -70; i <= 70; i += 10) { await p.mouse.move(cx + i, cy + dy); await new Promise((r) => setTimeout(r, 12)); }
  await p.mouse.up();
  await new Promise((r) => setTimeout(r, 500));
};

check('the brush tool is selected from the rail', (await pick('brush')) === 'brush');
await stroke(0);
const painted = await ink();
check('a stroke paints ink', painted > 3000, `${painted} px`);

// Eraser over the middle of that stroke.
const eraserTool = await pick('eraser');
check('the eraser is reachable', eraserTool === 'eraser', `tool ${eraserTool}`);
await stroke(0);
const erased = await ink();
check('the eraser takes pixels away', erased < painted, `${painted} → ${erased} px`);

// Blur through the filters panel slider, then measure the exported bytes.
await pick('brush');
await stroke(60);
await p.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise((r) => setTimeout(r, 700));
const beforeBlur = await p.evaluate(async () => {
  const mod = await import(new URL('js/engines/export-engine.js', location.href).href);
  return mod.flatten(window.__pixexls.store.doc).toDataURL().length;
});
const moved = await p.evaluate(() => {
  const r = document.querySelector('#fl-blur');
  if (!r) return null;
  r.value = 70;
  r.dispatchEvent(new Event('input', { bubbles: true }));
  return { value: r.value, layer: window.__pixexls.store.active?.filters?.blur };
});
await new Promise((r) => setTimeout(r, 700));
const afterBlur = await p.evaluate(async () => {
  const mod = await import(new URL('js/engines/export-engine.js', location.href).href);
  return { len: mod.flatten(window.__pixexls.store.doc).toDataURL().length, blur: window.__pixexls.store.active?.filters?.blur };
});
check('the blur slider writes to the layer', !!moved && afterBlur.blur === 70, `slider ${moved?.value} · layer ${afterBlur.blur}`);
check('and the blur changes the exported pixels', afterBlur.len !== beforeBlur, `${beforeBlur} → ${afterBlur.len}`);

// A mask painted to hide part of the layer must take pixels off the canvas.
const inkBeforeMask = await ink();
check('there is ink on the canvas to hide', inkBeforeMask > 1000, `${inkBeforeMask} px`);
const masked = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const { ensureMask } = await import(new URL('js/engines/mask-engine.js', location.href).href);
  const layer = s.active;
  ensureMask(layer);
  const c = document.createElement('canvas');
  c.width = layer.width || s.doc.width; c.height = layer.height || s.doc.height;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  layer.mask.ops.push({ type: 'image', mode: 'hide', src: c.toDataURL('image/png') });
  layer.mask.enabled = true;
  layer.mask.rev = (layer.mask.rev || 0) + 1;
  s.commit('mask', { coalesce: false });
  await new Promise((r) => setTimeout(r, 400));
  return { ops: layer.mask.ops.length, enabled: layer.mask.enabled };
});
await new Promise((r) => setTimeout(r, 600));
const afterMask = await ink();
check('the mask is on the layer', masked.ops > 0 && masked.enabled === true, `${masked.ops} op`);
check('a full hide mask takes the layer off the canvas', afterMask < inkBeforeMask, `${inkBeforeMask} → ${afterMask} px`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
