// Phase 2c E2E: vector pen tool — create, bend, edit nodes, close, export to SVG, persist.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = [];
const errors = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  userDataDir: fs.mkdtempSync(nodePath.join(os.tmpdir(), 'pxprofile5-'))
});
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

const box = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const zoom = await page.evaluate(() => window.__pixexls.store.view.zoom);
const at = (dx, dy) => ({ x: box.x + dx * zoom, y: box.y + dy * zoom });

async function tap(p) {
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 160));
}
async function drag(p1, p2, steps = 8) {
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(p1.x + ((p2.x - p1.x) * i) / steps, p1.y + ((p2.y - p1.y) * i) / steps);
    await new Promise((r) => setTimeout(r, 14));
  }
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 200));
}

await page.click('[data-tool="pen"]');
await new Promise((r) => setTimeout(r, 200));

// three points, the middle one bent by dragging
await tap(at(200, 300));
await drag(at(500, 500), at(560, 380), 6);
await tap(at(800, 320));

let path = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return l ? { nodes: l.nodes.length, bent: l.nodes.some((n) => n.outX || n.outY), closed: l.closed } : null;
});
check('pen tool creates a path layer with three nodes', !!path && path.nodes === 3, JSON.stringify(path));
check('dragging a node bends the curve (bezier handles)', !!path && path.bent === true);

// node editing with the move tool
await page.click('[data-tool="move"]');
await new Promise((r) => setTimeout(r, 200));
const before = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return { x: l.nodes[0].x, y: l.nodes[0].y };
});
await drag(at(before.x, before.y), at(before.x + 80, before.y + 60), 8);
const after = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return { x: l.nodes[0].x, y: l.nodes[0].y };
});
check('move tool drags a single node', Math.abs(after.x - before.x) > 40 && Math.abs(after.y - before.y) > 20,
  `${JSON.stringify(before)} → ${JSON.stringify(after)}`);

// close the path
await page.click('[data-tool="pen"]');
await new Promise((r) => setTimeout(r, 200));
await tap(at(after.x, after.y));
const closed = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return { closed: l.closed, tool: window.__pixexls.store.tool };
});
check('tapping the first node closes the path', closed.closed === true && closed.tool === 'move', JSON.stringify(closed));

// the path paints real pixels
const painted = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.type === 'path');
  const data = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 20) filled += 1;
  return { filled, fill: l.fill };
});
check('closed path fills real pixels', painted.filled > 5000, `${painted.filled} px`);

// undo/redo around path edits
await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 300));
const afterUndo = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return l ? l.closed : null;
});
check('undo reverts the path close', afterUndo === false, `closed=${afterUndo}`);
await page.click('#btn-redo');
await new Promise((r) => setTimeout(r, 300));

// SVG export keeps a real vector path
const svg = await page.evaluate(async () => {
  const mod = await import('./js/engines/svg-writer.js');
  const text = mod.buildSvg(window.__pixexls.store.doc);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const pathEl = doc.querySelector('path');
  return { hasPath: !!pathEl, d: pathEl ? pathEl.getAttribute('d').slice(0, 60) : '', curves: pathEl ? (pathEl.getAttribute('d').match(/C/g) || []).length : 0 };
});
check('SVG export contains a real vector path', svg.hasPath && svg.curves >= 2, `curves=${svg.curves}`);

// persistence
await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return l ? { nodes: l.nodes.length, closed: l.closed } : null;
});
check('path survives save + reload', !!restored && restored.nodes === 3 && restored.closed === true, JSON.stringify(restored));
await page.screenshot({ path: `${SHOTS}/40-path.png` });

check('no console/page errors in path pass', errors.length === 0, errors.slice(0, 4).join(' | '));

fs.writeFileSync(`${SHOTS}/results5.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
