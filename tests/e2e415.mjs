// req. 49 — the automatic half of smart layout: one command puts every visible layer on a tidy grid
// inside the artboard, with no overlaps, and one undo puts them all back.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const setup = await p.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 800;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const sizes = [[120, 80], [200, 60], [90, 90], [150, 120], [100, 40]];
  sizes.forEach(([w, h], i) => s.addLayer('shape', { shape: 'rect', x: 10 + i * 7, y: 10 + i * 9, w, h, color: '#7c3aed' }));
  s.commit('f', { coalesce: false });
  return s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h }));
});
check('five overlapping layers are set up', setup.length === 5, `${setup.length} layers`);

// The command, run the way a person runs it: through the menu item.
const clicked = await p.evaluate(async () => {
  const menus = [...document.querySelectorAll('[data-menu]')].filter((el) => !el.disabled);
  for (const btn of menus) {
    btn.click();
    await new Promise((r) => setTimeout(r, 180));
    const item = [...document.querySelectorAll('.menu-pop .mi')].find((el) => /تخطيط تلقائي/.test(el.textContent));
    if (item) {
      item.click();
      await new Promise((r) => setTimeout(r, 900));
      return { found: true, menu: btn.dataset.menu };
    }
    document.body.click();
    await new Promise((r) => setTimeout(r, 80));
  }
  return { found: false };
});
check('the auto-arrange command is in the menu', clicked.found === true, clicked.menu || 'not found');

const after = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const toast = document.getElementById('toast');
  return {
    layers: s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h })),
    toast: toast.hidden ? null : toast.textContent
  };
});
const moved = after.layers.filter((l, i) => l.x !== setup[i].x || l.y !== setup[i].y).length;
check('every layer moved', moved === 5, `${moved} of 5 moved`);
const inside = after.layers.every((l) => l.x >= 0 && l.y >= 0 && l.x + l.w <= 800 && l.y + l.h <= 800);
check('all of them are inside the artboard', inside);
const overlaps = [];
for (let i = 0; i < after.layers.length; i += 1) {
  for (let j = i + 1; j < after.layers.length; j += 1) {
    const a = after.layers[i]; const c = after.layers[j];
    if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) overlaps.push(`${i}/${j}`);
  }
}
check('no two layers overlap', overlaps.length === 0, overlaps.join(' '));
check('the user is told what happened', !!after.toast && /اترتّبت|Arranged/.test(after.toast), after.toast || 'no toast');

const undone = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  document.getElementById('btn-undo')?.click();
  await new Promise((r) => setTimeout(r, 600));
  return s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y }));
});
const back = undone.filter((l, i) => l.x === setup[i].x && l.y === setup[i].y).length;
check('one undo puts every layer back', back === 5, `${back} of 5 back in place`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/auto-layout.png' });
await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
