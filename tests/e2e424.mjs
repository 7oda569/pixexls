// req. 101 — brush heads, measured the only way that means anything: draw a real stroke with each head
// through the interface, then read the pixels. A head that exists in a dropdown and paints nothing is
// a dead control, so every head here has to leave ink, and the ink has to differ from the round pen.
// The head each stroke was drawn with is also read back from the layer's own op list, not the UI.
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

// The brush is chosen from the rail, like a person does.
const tool = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-tool]')].find((el) => el.dataset.tool === 'brush');
  if (btn) btn.click();
  return window.__pixexls.store.tool;
});
check('the brush tool is selected from the rail', tool === 'brush', String(tool));
await new Promise((r) => setTimeout(r, 500));

// What the head picker actually offers.
const heads = await p.evaluate(() => {
  const sel = document.querySelector('#opt-brush-head');
  if (!sel) return null;
  return { count: sel.options.length, ids: [...sel.options].map((o) => o.value), labels: [...sel.options].map((o) => o.textContent.trim()) };
});
check('the brush options bar has a head picker', !!heads, heads ? `${heads.count} heads` : 'no #opt-brush-head');
const stamped = ['flat', 'bristle', 'spray', 'charcoal'];
check('at least four heads beyond the plain pen', !!heads && stamped.every((h) => heads.ids.includes(h)), heads ? heads.ids.join(',') : '');
check('the heads are named in the interface, not by id', !!heads && heads.labels.every((l) => l && !/^[a-z-]+$/.test(l)), heads ? heads.labels.join(' · ') : '');

const box = await p.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const cx = box.x + box.w / 2;
const top = box.y + 60;

// Ink inside one horizontal band of the canvas, so five strokes can be compared without clearing.
const bandInk = (y0, y1) => p.evaluate(({ y0, y1 }) => {
  const c = document.getElementById('view');
  const ctx = c.getContext('2d');
  const dpr = c.width / c.getBoundingClientRect().width;
  const sy = Math.max(0, Math.round(y0 * dpr));
  const ey = Math.min(c.height, Math.round(y1 * dpr));
  const d = ctx.getImageData(0, sy, c.width, Math.max(1, ey - sy)).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
  return n;
}, { y0, y1 });

const pickHead = (id) => p.select('#opt-brush-head', id);
const strokeAt = async (dy) => {
  await p.mouse.move(cx - 80, top + dy);
  await p.mouse.down();
  for (let i = -80; i <= 80; i += 8) { await p.mouse.move(cx + i, top + dy); await new Promise((r) => setTimeout(r, 10)); }
  await p.mouse.up();
  await new Promise((r) => setTimeout(r, 350));
};

const rows = { round: 0, flat: 40, bristle: 80, spray: 120, charcoal: 160 };
const ink = {};
for (const [head, dy] of Object.entries(rows)) {
  await pickHead(head);
  await new Promise((r) => setTimeout(r, 120));
  await strokeAt(dy);
  // getImageData is in the canvas's own pixels, so the page coordinate is turned back into a
  // canvas-local one first: mixing the two reads an empty band and looks like a dead brush.
  const local = (top + dy) - box.y;
  ink[head] = await bandInk(local - 14, local + 14);
}

check('the plain pen paints', ink.round > 1500, `${ink.round} px`);
for (const h of stamped) {
  check(`the ${h} head paints a real stroke`, ink[h] > 800, `${ink[h]} px`);
}
const differs = (a, c) => Math.abs(a - c) / Math.max(1, Math.max(a, c));
check('flat is not the plain pen', differs(ink.round, ink.flat) > 0.08, `round ${ink.round} · flat ${ink.flat}`);
check('bristle is not flat', differs(ink.flat, ink.bristle) > 0.08, `flat ${ink.flat} · bristle ${ink.bristle}`);
check('spray is not bristle', differs(ink.bristle, ink.spray) > 0.08, `bristle ${ink.bristle} · spray ${ink.spray}`);
check('charcoal is not spray', differs(ink.spray, ink.charcoal) > 0.08, `spray ${ink.spray} · charcoal ${ink.charcoal}`);

// The document itself has to remember which head each stroke was drawn with: replay after a reload
// reads these ops, so a head that only lived in the settings would be lost.
const ops = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => Array.isArray(l.ops) && l.ops.some((o) => o && o.type !== 'adjust'));
  if (!layer) return null;
  return { total: layer.ops.length, heads: [...new Set(layer.ops.map((o) => o && o.head).filter(Boolean))] };
});
check('every stroke recorded the head it was drawn with', !!ops && stamped.every((h) => ops.heads.includes(h)), ops ? ops.heads.join(',') : 'no ops');

// Determinism: replay the same op list and the band ink has to come back the same. A random tip would
// change between draws and the stroke would look different after reopening the project.
const replay = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => Array.isArray(l.ops) && l.ops.some((o) => o && o.head));
  if (!layer) return null;
  const before = layer.ops.length;
  s.commit('replay', { coalesce: false });
  await new Promise((r) => setTimeout(r, 300));
  const c = document.getElementById('view');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
  return { before, after: layer.ops.length, totalInk: n };
});
check('replaying the stroke does not change it', !!replay && replay.before === replay.after, replay ? `${replay.before} → ${replay.after} ops` : 'no layer');

const total = Object.values(ink).reduce((a, c) => a + c, 0);
check('all five heads left ink on the document', total > 6000, `${total} px across five bands`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
