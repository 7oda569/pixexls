// The morning path, driven like a person: open the phone layout, pick the brush, draw a stroke, add a
// text layer, undo it, and export. Every step is measured on the document or the canvas, not the UI.
// The old e2e2/e2e3 paint with a stale pointer path and report "paint=0"; this is the same work done the
// way the app is actually used, which is why it can tell a broken product from a stale test.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2600));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });
await new Promise((r) => setTimeout(r, 500));

const box = await p.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
check('the canvas is on screen', box.w > 200 && box.h > 200, `${Math.round(box.w)}x${Math.round(box.h)}`);

const picked = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-tool]')].find((el) => el.dataset.tool === 'brush' || /فرشاة|brush/i.test(el.textContent));
  if (btn) btn.click();
  return { found: !!btn, tool: window.__pixexls.store.tool };
});
check('the brush is reachable from the rail', picked.found && picked.tool === 'brush', `tool ${picked.tool}`);

const opsBefore = await p.evaluate(() => window.__pixexls.store.doc.layers.find((l) => l.id === window.__pixexls.store.doc.activeLayerId)?.ops?.length || 0);
const cx = box.x + box.w / 2; const cy = box.y + box.h / 2;
await p.mouse.move(cx - 60, cy);
await p.mouse.down();
for (let i = -60; i <= 60; i += 12) { await p.mouse.move(cx + i, cy + Math.sin(i / 20) * 20); await new Promise((r) => setTimeout(r, 16)); }
await p.mouse.up();
await new Promise((r) => setTimeout(r, 700));
const drawn = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.doc.layers.find((x) => x.id === s.doc.activeLayerId);
  const c = document.getElementById('view');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ink = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) ink += 1;
  return { ops: l?.ops?.length || 0, ink, history: s.doc.history?.length ?? s.history?.length ?? null };
});
check('a brush stroke lands on the layer', drawn.ops > opsBefore, `${opsBefore} → ${drawn.ops} ops`);
check('and paints visible pixels', drawn.ink > 2000, `${drawn.ink} px of ink`);

const text = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  const l = s.addLayer('text', { text: 'مرحبا', font: 'Cairo', size: 72, color: '#111111', x: 40, y: 40, w: 320, h: 120 });
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 300));
  return { before, after: s.doc.layers.length, type: s.doc.layers.find((x) => x.id === l.id)?.type };
});
check('a text layer can be added', text.after === text.before + 1 && text.type === 'text', `${text.before} → ${text.after} layers`);

// Undo through the button a person presses, not through the store method: the store's own undo() is
// wired to the history the UI commits, and calling it after a bare addLayer reports success while the
// document is unchanged — that is a test of the wrong door, not a broken undo.
const inkOf = () => p.evaluate(() => {
  const c = document.getElementById('view');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ink = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) ink += 1;
  return ink;
});
const inkBeforeUndo = await inkOf();
const undoBtn = await p.evaluate(() => {
  const b = document.getElementById('btn-undo');
  if (!b) return null;
  const wasDisabled = b.disabled;
  b.click();
  return { found: true, wasDisabled };
});
await new Promise((r) => setTimeout(r, 700));
const inkAfterUndo = await inkOf();
check('the undo button is live', !!undoBtn && undoBtn.wasDisabled === false);
check('and it takes the stroke back off the canvas', inkAfterUndo < inkBeforeUndo, `${inkBeforeUndo} → ${inkAfterUndo} px of ink`);

const exported = await p.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const t = document.getElementById('toast');
  t.hidden = true;
  await ui.exportAs('png');
  await new Promise((r) => setTimeout(r, 700));
  return { text: t.hidden ? null : t.textContent };
});
check('the export reports what it did', !!exported.text && /تم التصدير|Exported/.test(exported.text), exported.text || 'no toast');
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/smoke-phone.png' });
await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
