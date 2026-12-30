// Phase 2h E2E: selection combine modes (new / add / subtract) clip painting correctly.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile10-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
// The first-run card arrived after this test was written: it covers the toolbar, so a click on the
// selection tool landed on the card and the tool was never selected. Dismiss it the way a user does.
await page.evaluate(async () => {
  try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {}
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));

const box = await page.evaluate(() => {
  const r = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const zoom = await page.evaluate(() => window.__pixexls.store.view.zoom);
const at = (dx, dy) => ({ x: box.x + dx * zoom, y: box.y + dy * zoom });
async function drag(p1, p2, steps = 8) {
  await page.mouse.move(p1.x, p1.y); await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(p1.x + ((p2.x - p1.x) * i) / steps, p1.y + ((p2.y - p1.y) * i) / steps);
    await new Promise((r) => setTimeout(r, 14));
  }
  await page.mouse.up(); await new Promise((r) => setTimeout(r, 200));
}

// big rectangle selection
await page.click('[data-tool="select-rect"]');
await drag(at(150, 150), at(750, 750));
let sel = await page.evaluate(() => ({ active: window.__pixexls.store.selection.active, mode: window.__pixexls.store.selection.mode }));
check('rectangle selection starts the selection', sel.active && sel.mode === 'rect', JSON.stringify(sel));

// subtract a square inside it
await page.evaluate(() => window.__pixexls.store.setSelectCombine('subtract'));
await drag(at(350, 350), at(550, 550));
const combine = await page.evaluate(() => window.__pixexls.store.selection.combine);
check('subtract mode is recorded on the selection', combine === 'subtract', combine);

// paint across the whole area: the hole must stay clean
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.toolSettings.brush.size = 90;
  store.toolSettings.brush.color = '#ff0000';
  store.setTool('brush');
});
await drag(at(200, 450), at(700, 450), 20);
const alpha = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const inside = view.vctx.getImageData(300, 450, 1, 1).data[3];   // inside selection, outside the hole
  const hole = view.vctx.getImageData(450, 450, 1, 1).data[3];     // inside the subtracted hole
  const outside = view.vctx.getImageData(850, 850, 1, 1).data[3];  // outside the selection
  return { inside, hole, outside };
});
check('subtracted hole stays unpainted', alpha.inside > 0 && alpha.hole === 0 && alpha.outside === 0, JSON.stringify(alpha));
await page.screenshot({ path: `${SHOTS}/90-selection-subtract.png` });

// add mode brings another region in
await page.evaluate(() => window.__pixexls.store.setSelectCombine('add'));
await page.click('[data-tool="select-rect"]');
await drag(at(800, 800), at(950, 950));
await page.evaluate(() => window.__pixexls.store.setTool('brush'));
await drag(at(820, 880), at(940, 880), 10);
const added = await page.evaluate(() => {
  const { view } = window.__pixexls;
  return { added: view.vctx.getImageData(880, 880, 1, 1).data[3], hole: view.vctx.getImageData(450, 450, 1, 1).data[3] };
});
check('add mode paints in the added region and keeps the hole', added.added > 0 && added.hole === 0, JSON.stringify(added));

await page.evaluate(() => window.__pixexls.store.deselect());
const cleared = await page.evaluate(() => window.__pixexls.store.selection.active);
check('deselect clears the selection', cleared === false);

check('no console/page errors in selection pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results10.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
