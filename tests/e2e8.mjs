// Phase 2f E2E: motion blur + gradient map filters.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile8-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { replayOps } = await import('./js/engines/paint-engine.js');
  const layer = store.active;
  layer.ops.push({ type: 'brush', color: '#e8b464', size: 120, hardness: 0.9, opacity: 1, points: [{ x: 300, y: 300 }, { x: 700, y: 500 }] });
  layer.rev = (layer.rev || 0) + 1;
  replayOps(layer);
  store.commit('fx-fixture');
});
await new Promise((r) => setTimeout(r, 300));

const sample = async () => page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let opaque = 0, sumR = 0, sumG = 0, sumB = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 40) { opaque += 1; sumR += d[i]; sumG += d[i + 1]; sumB += d[i + 2]; }
  }
  return { opaque, r: Math.round(sumR / Math.max(1, opaque)), g: Math.round(sumG / Math.max(1, opaque)), b: Math.round(sumB / Math.max(1, opaque)) };
});

const before = await sample();
await page.evaluate(() => window.__pixexls.ui.openSheet('filters'));
await new Promise((r) => setTimeout(r, 400));
const panelOk = await page.evaluate(() => !!document.querySelector('#fl-motion') && !!document.querySelector('#fl-gradmap'));
check('filters panel exposes motion blur and gradient map', panelOk);

await page.evaluate(() => {
  const m = document.querySelector('#fl-motion'); m.value = 80; m.dispatchEvent(new Event('input', { bubbles: true }));
  const a = document.querySelector('#fl-motion-angle'); a.value = 0; a.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 700));
const afterMotion = await sample();
check('motion blur smears the layer (more covered pixels)', afterMotion.opaque > before.opaque * 1.02,
  `${before.opaque} → ${afterMotion.opaque}`);
const motionVal = await page.evaluate(() => window.__pixexls.store.active.filters.motion);
check('motion value is stored on the layer', motionVal === 80, `motion=${motionVal}`);

await page.evaluate(() => {
  const g = document.querySelector('#fl-gradmap'); g.value = 100; g.dispatchEvent(new Event('input', { bubbles: true }));
  const from = document.querySelector('#fl-grad-from'); from.value = '#0000ff'; from.dispatchEvent(new Event('input', { bubbles: true }));
  const to = document.querySelector('#fl-grad-to'); to.value = '#00ff00'; to.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 900));
const afterMap = await sample();
check('gradient map recolours the layer toward blue/green', afterMap.b >= afterMotion.b + 10 || afterMap.g >= afterMotion.g + 10 || afterMap.r < afterMotion.r - 20,
  `before rgb(${afterMotion.r},${afterMotion.g},${afterMotion.b}) → after rgb(${afterMap.r},${afterMap.g},${afterMap.b})`);
await page.screenshot({ path: `${SHOTS}/70-extra-filters.png` });

const resetOk = await page.evaluate(() => {
  window.__pixexls.store.resetFilters();
  const f = window.__pixexls.store.active.filters;
  return f.motion === 0 && f.gradMap === 0;
});
check('reset filters clears the new filters too', resetOk);

check('no console/page errors in extra-filters pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results8.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
