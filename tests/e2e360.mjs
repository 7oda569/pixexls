// Item 50 — align and distribute. Every button is pressed the way a finger would (elementFromPoint
// on the button itself), and the result is read from the document coordinates, not from the panel.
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

const seed = async () => page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1000; s.doc.height = 800;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const ids = [];
  const mk = (x, y, w, h) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h, fill: '#333333', shape: 'rect', rev: (l.rev || 0) + 1 });
    ids.push(l.id);
  };
  mk(100, 100, 120, 60);
  mk(400, 260, 200, 100);
  mk(700, 500, 80, 40);
  s.commit('seed');
  s.selectedLayerIds = ids;
  s.multiSelectMode = true;
  s.bus.emit('doc:changed', s.doc);
  window.__pixexls.ui.openSheet('smartLayout');
  return ids;
});
const coords = () => page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x), y: Math.round(l.y), w: l.w, h: l.h })).sort((a, b) => a.id.localeCompare(b.id)));

await seed();
await new Promise(r => setTimeout(r, 900));

// every button in the align row must be hit-testable on its own, with no scrolling
const hits = await page.evaluate(() => {
  const ids = ['slx-al-left', 'slx-al-hcenter', 'slx-al-right', 'slx-al-top', 'slx-al-vcenter', 'slx-al-bottom', 'slx-dist-x', 'slx-dist-y'];
  return ids.map((id) => {
    const b = document.getElementById(id);
    if (!b) return { id, ok: false, why: 'missing' };
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { id, ok: !!hit && (hit.id === id || b.contains(hit)), why: hit ? (hit.id || hit.className) : 'none', rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) } };
  });
});
check('all eight buttons are pressable by their own hit-test', hits.every((h) => h.ok), JSON.stringify(hits.map((h) => h.id + ':' + (h.ok ? 'ok' : h.why))));

const press = (id) => page.evaluate((bid) => {
  const b = document.getElementById(bid);
  if (!b) return 'missing';
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || (hit.id !== bid && !b.contains(hit))) return 'blocked by ' + (hit ? hit.id || hit.className : 'nothing');
  hit.click();
  return 'ok';
}, id);

// align left
check('align-left pressed', (await press('slx-al-left')) === 'ok');
let c = await coords();
check('align-left puts every left edge on the selection\'s left edge', c.every((l) => l.x === Math.min(...c.map((v) => v.x))), JSON.stringify(c.map((l) => l.x)));

// align right
await seed(); await new Promise(r => setTimeout(r, 700));
check('align-right pressed', (await press('slx-al-right')) === 'ok');
c = await coords();
const rights = c.map((l) => l.x + l.w);
check('align-right puts every right edge on the same line', new Set(rights).size === 1, JSON.stringify(rights));

// centre horizontally
await seed(); await new Promise(r => setTimeout(r, 700));
await press('slx-al-hcenter');
c = await coords();
const centres = c.map((l) => l.x + l.w / 2);
check('centre-h puts every centre on the same vertical line', new Set(centres.map((v) => Math.round(v))).size === 1, JSON.stringify(centres));

// top / bottom / centre vertically
await seed(); await new Promise(r => setTimeout(r, 700));
await press('slx-al-top');
c = await coords();
check('align-top puts every top edge on the same line', new Set(c.map((l) => l.y)).size === 1, JSON.stringify(c.map((l) => l.y)));

await seed(); await new Promise(r => setTimeout(r, 700));
await press('slx-al-bottom');
c = await coords();
check('align-bottom puts every bottom edge on the same line', new Set(c.map((l) => l.y + l.h)).size === 1, JSON.stringify(c.map((l) => l.y + l.h)));

await seed(); await new Promise(r => setTimeout(r, 700));
await press('slx-al-vcenter');
c = await coords();
check('centre-v puts every middle on the same horizontal line', new Set(c.map((l) => Math.round(l.y + l.h / 2))).size === 1, JSON.stringify(c.map((l) => l.y + l.h / 2)));

// distribute horizontally: the three gaps must be equal, and the outer items must not move
await seed(); await new Promise(r => setTimeout(r, 700));
const before = await coords();
await press('slx-dist-x');
c = await coords();
const byX = [...c].sort((a, b) => a.x - b.x);
const gaps = [1, 2].map((i) => byX[i].x - (byX[i - 1].x + byX[i - 1].w));
check('distribute-h leaves equal gaps', Math.abs(gaps[0] - gaps[1]) <= 1, JSON.stringify(gaps));
const leftMost = byX[0], rightMost = byX[byX.length - 1];
const wasLeft = Math.min(...before.map((l) => l.x));
const wasRight = Math.max(...before.map((l) => l.x + l.w));
check('distribute-h keeps the outer items where they were', leftMost.x === wasLeft && rightMost.x + rightMost.w === wasRight, `${leftMost.x} vs ${wasLeft} · ${rightMost.x + rightMost.w} vs ${wasRight}`);

// distribute vertically
await seed(); await new Promise(r => setTimeout(r, 700));
await press('slx-dist-y');
c = await coords();
const byY = [...c].sort((a, b) => a.y - b.y);
const vgaps = [1, 2].map((i) => byY[i].y - (byY[i - 1].y + byY[i - 1].h));
check('distribute-v leaves equal gaps', Math.abs(vgaps[0] - vgaps[1]) <= 1, JSON.stringify(vgaps));

// distribute with two items must refuse, not move anything
await seed(); await new Promise(r => setTimeout(r, 700));
const twoBefore = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.selectedLayerIds = [s.doc.layers[0].id, s.doc.layers[1].id];
  s.multiSelectMode = true;
  s.bus.emit('doc:changed', s.doc);
  return s.doc.layers.map((l) => Math.round(l.x) + ',' + Math.round(l.y)).join('|');
});
await press('slx-dist-x');
const twoAfter = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => Math.round(l.x) + ',' + Math.round(l.y)).join('|'));
check('distribute with two items changes nothing', twoBefore === twoAfter, twoAfter);
const refused = await page.evaluate(() => document.querySelector('#slx-align-status')?.textContent || '');
check('and says why', /٣|3/.test(refused), refused);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
