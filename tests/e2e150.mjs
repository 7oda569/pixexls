// Smart guides E2E: the engine snaps to layers and the canvas centre, the drag really lands on the
// snapped pixel, the guide line is drawn on the overlay, and grid snapping still wins when on.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile150-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const engine = await page.evaluate(async () => {
  const g = await import(new URL('js/engines/guides-engine.js', document.baseURI).href);
  const doc = { width: 1000, height: 800, layers: [
    { id: 'a', x: 100, y: 100, w: 200, h: 100, visible: true },
    { id: 'b', x: 304, y: 500, w: 150, h: 80, visible: true }
  ] };
  return {
    edge: g.computeSnap(doc, { x: 296, y: 500, w: 150, h: 80 }, { excludeIds: ['b'] }),
    centre: g.computeSnap(doc, { x: 420, y: 300, w: 160, h: 60 }, { excludeIds: [] }),
    far: g.computeSnap(doc, { x: 620, y: 260, w: 60, h: 60 }, { excludeIds: [] }),
    hiddenIgnored: g.snapTargets({ width: 500, height: 500, layers: [{ id: 'h', x: 10, y: 10, w: 5, h: 5, visible: false }] }, [])
  };
});
check('بيتعلّق على حرف طبقة تانية', engine.edge.snappedX === true && engine.edge.x === 300, `${engine.edge.x} · guides=${engine.edge.guides.length}`);
check('وبيتعلّق على نص الكانفس', engine.centre.snappedX === true && engine.centre.guides[0].kind === 'canvas' && engine.centre.guides[0].value === 500, JSON.stringify(engine.centre.guides));
check('وبرّه المسافة (٦px) مابيتعلّقش', engine.far.snappedX === false && engine.far.snappedY === false, JSON.stringify(engine.far.guides));
check('والطبقات المخفية مش أهداف للعلوق', engine.hiddenIgnored.x.length === 3, `${engine.hiddenIgnored.x.length} خط أفقي (الكانفس بس)`);

// A real drag: layer b starts 4px away from a's right edge and must land exactly on it.
const drag = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const view = window.__pixexls.view;
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  s.addLayer('shape', { shape: 'rect', x: 100, y: 400, w: 200, h: 200, fill: '#d92b2b', radius: 0 });
  const a = s.doc.layers[0].id;
  s.addLayer('shape', { shape: 'rect', x: 330, y: 120, w: 200, h: 200, fill: '#2b6fd9', radius: 0 });
  const b = s.doc.layers[1].id;
  s.doc.activeLayerId = b;
  s.grid.snap = false;
  s.setTool('move');
  s.view.zoom = 1; s.view.panX = 0; s.view.panY = 0; s.view.fit = false;
  view.applyTransform();
  await new Promise((r) => setTimeout(r, 300));
  return { a, b, tool: s.tool, before: s.doc.layers[1].x, active: s.doc.activeLayerId };
});

// The pointer mapping uses the wrap's rect and the current zoom, so the test asks for both.
const mapping = await page.evaluate(() => {
  const r = window.__pixexls.view.wrap.getBoundingClientRect();
  return { x: r.x, y: r.y, zoom: window.__pixexls.store.view.zoom };
});
const toPage = (dx, dy) => ({ x: mapping.x + dx * mapping.zoom, y: mapping.y + dy * mapping.zoom });
// Grab the blue layer near its centre and pull it 30px left, which lands 4px off the red layer's edge.
const start = toPage(430, 220);
const startX = start.x;
const startY = start.y;
await page.mouse.move(startX, startY);
await page.mouse.down();
await page.mouse.move(startX - 34 * mapping.zoom, startY, { steps: 6 });
await wait(150);
const during = await page.evaluate(() => ({ x: window.__pixexls.store.doc.layers[1].x, move: !!window.__pixexls.view.moveDraft, tool: window.__pixexls.store.tool, zoom: window.__pixexls.store.view.zoom, guides: (window.__pixexls.view.guides || []).map((g) => ({ axis: g.axis, value: g.value })) }));
console.log('   during:', JSON.stringify(during), 'mapping:', JSON.stringify(mapping));
await page.mouse.up();
await wait(200);
const after = await page.evaluate(() => ({ x: window.__pixexls.store.doc.layers[1].x, guides: (window.__pixexls.view.guides || []).length, aRight: window.__pixexls.store.doc.layers[0].x + window.__pixexls.store.doc.layers[0].w }));
check('السحب الحقيقي بيسيب الطبقة على حرف التانية بالظبط', after.x === after.aRight, `x=${after.x} · حرف التانية=${after.aRight} (قبل: ${drag.before}، والمطلوب من غير علوق 296)`);
check('وخط الدليل بيظهر أثناء السحب', during.guides.length >= 1 && during.guides[0].axis === 'x', JSON.stringify(during.guides));
check('وبيتشال بعد ما تسيب', after.guides === 0, `${after.guides} خط`);

const gridWins = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const view = window.__pixexls.view;
  s.grid.snap = true;
  s.grid.size = 40;
  s.setTool('move');
  s.doc.layers[1].x = 296;
  const rect = view.stage.getBoundingClientRect();
  return { stage: { x: rect.x, y: rect.y }, x: s.doc.layers[1].x };
});
await page.mouse.move(start.x, start.y);
await page.mouse.down();
await page.mouse.move(start.x - 4 * mapping.zoom, start.y, { steps: 3 });
await wait(120);
const withGrid = await page.evaluate(() => ({ x: window.__pixexls.store.doc.layers[1].x, guides: (window.__pixexls.view.guides || []).length }));
await page.mouse.up();
check('لما snap الشبكة شغال، الشبكة هي اللي بتحكم ومفيش أدلة', withGrid.x % 40 === 0 && withGrid.guides === 0, `x=${withGrid.x} · guides=${withGrid.guides}`);

const toggle = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.grid.snap = false;
  const btn = document.querySelector('#opt-guides');
  if (!btn) return { has: false, guides: s.guides };
  btn.click();
  await new Promise((r) => setTimeout(r, 150));
  const off = s.guides;
  document.querySelector('#opt-guides').click();
  await new Promise((r) => setTimeout(r, 150));
  return { has: true, off, on: s.guides, cls: document.querySelector('#opt-guides').className };
});
check('زرار «الأدلة الذكية» بيقفل ويفتح', toggle.has === true && toggle.off === false && toggle.on === true, JSON.stringify(toggle));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
