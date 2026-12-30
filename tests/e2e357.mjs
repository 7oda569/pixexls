// Smart guides: a drag that lands near another layer's edge must SNAP to it — the test compares the
// numbers, not whether a line appeared. Driven by real touch events, because the user is on a phone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

// two layers, a known geometry
const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 600; s.doc.height = 600;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (x, y, fill) => {
    const id = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (id && id.id ? id.id : id)) || s.active;
    l.x = x; l.y = y; l.w = 200; l.h = 80; l.fill = fill; l.shape = 'rect'; l.rev = (l.rev || 0) + 1;
    return l.id;
  };
  const a = mk(100, 100, '#e11d48');
  const b = mk(300, 420, '#2563eb');
  s.commit('setup');
  s.setActiveLayer(b);
  s.tool = 'move';
  const wrap = document.getElementById('view').parentElement;
  const r = wrap.getBoundingClientRect();
  return { a, b, zoom: s.view.zoom, rect: { left: r.left, top: r.top }, layers: s.doc.layers.map((l) => ({ id: l.id, x: l.x, y: l.y })) };
});
check('two layers are set up', setup.layers.length === 2, JSON.stringify(setup.layers));

const cdp = await page.createCDPSession();
const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 6, radiusY: 6, force: 1 }]
});
const toScreen = (docX, docY) => ({ x: setup.rect.left + docX * setup.zoom, y: setup.rect.top + docY * setup.zoom });

// drag B so its left edge lands 6 document px away from A's left edge (inside the snap threshold)
const startDoc = { x: 400, y: 460 };
const endDoc = { x: 206, y: 460 };   // B.x becomes 300-194=106 → inside 10px of A's left edge (100)
const s0 = toScreen(startDoc.x, startDoc.y);
const s1 = toScreen(endDoc.x, endDoc.y);
await touch('touchStart', s0.x, s0.y);
for (let i = 1; i <= 6; i += 1) {
  await touch('touchMove', s0.x + ((s1.x - s0.x) * i) / 6, s0.y + ((s1.y - s0.y) * i) / 6);
  await new Promise(r => setTimeout(r, 40));
}
await new Promise(r => setTimeout(r, 200));
const during = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const b = s.doc.layers.find((l) => l.fill === '#2563eb');
  const view = window.__pixexls.view;
  return { x: Math.round(b.x), guides: (view.guides || []).map((g) => g.axis + ':' + Math.round(g.value) + ':' + g.kind) };
});
await touch('touchEnd', s1.x, s1.y);
await new Promise(r => setTimeout(r, 300));
const after = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const b = s.doc.layers.find((l) => l.fill === '#2563eb');
  const view = window.__pixexls.view;
  return { x: Math.round(b.x), guides: (view.guides || []).length };
});

check('a drag near another layer’s edge snaps to it exactly', after.x === 100, `x=${after.x} (dragged to 106, wanted 100)`);
check('the guide shows while dragging', during.guides.some((g) => g.startsWith('x:100')), JSON.stringify(during.guides));
check('the guide is gone after release', after.guides === 0, String(after.guides));

// a drag far from any edge must not snap
const live = await page.evaluate(() => {
  const b = window.__pixexls.store.doc.layers.find((l) => l.fill === '#2563eb');
  window.__pixexls.store.setActiveLayer(b.id);
  window.__pixexls.store.tool = 'move';
  return { x: b.x, y: b.y, w: b.w, h: b.h };
});
const s2 = toScreen(live.x + live.w / 2, live.y + live.h / 2);
const s3 = toScreen(live.x + live.w / 2 + 37, live.y + live.h / 2 + 61);
await touch('touchStart', s2.x, s2.y);
for (let i = 1; i <= 5; i += 1) {
  await touch('touchMove', s2.x + ((s3.x - s2.x) * i) / 5, s2.y);
  await new Promise(r => setTimeout(r, 40));
}
await touch('touchEnd', s3.x, s3.y);
await new Promise(r => setTimeout(r, 300));
const free = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const b = s.doc.layers.find((l) => l.fill === '#2563eb');
  return Math.round(b.x);
});
check('a drag away from everything keeps its own position', Math.abs(free - (live.x + 37)) < 12, `${free} vs ${live.x + 37}`);

// equal gaps: a box between two neighbours snaps to the middle of the gap
const gap = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/guides-engine.js', document.baseURI).href);
  const doc = { width: 600, height: 600, guides: [], layers: [
    { id: 'L', x: 100, y: 400, w: 200, h: 80, visible: true },
    { id: 'R', x: 600, y: 400, w: 200, h: 80, visible: true },
    { id: 'M', x: 396, y: 400, w: 100, h: 80, visible: true }
  ] };
  // gaps 300..396 (96) and 496..600 (104): the equal position is 400
  const snapped = m.computeSnap(doc, { x: 396, y: 400, w: 100, h: 80 }, { excludeIds: ['M'], threshold: 12 });
  const noSnap = m.computeSnap(doc, { x: 340, y: 400, w: 100, h: 80 }, { excludeIds: ['M'], threshold: 12 });
  return {
    x: Math.round(snapped.x),
    guides: snapped.guides.map((g) => g.kind),
    far: Math.round(noSnap.x),
    farXSnapped: noSnap.snappedX,
    farGuides: noSnap.guides.length
  };
});
check('a box between two neighbours snaps to equal gaps', gap.x === 400 && gap.guides.includes('space'), JSON.stringify(gap));
check('far from equal gaps it does not snap on that axis', gap.far === 340 && gap.farXSnapped === false, JSON.stringify(gap));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
