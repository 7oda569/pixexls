// Phase 2g E2E: shape library — presets insert as editable vector paths.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile9-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(() => window.__pixexls.ui.openSheet('shapes'));
await new Promise((r) => setTimeout(r, 400));
const buttons = await page.evaluate(() => document.querySelectorAll('[data-shape]').length);
check('shape library lists every preset', buttons === 10, `${buttons} presets`);
await page.screenshot({ path: `${SHOTS}/80-shapes.png` });

await page.evaluate(() => document.querySelector('[data-shape="star5"]').click());
await new Promise((r) => setTimeout(r, 500));
const star = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'path');
  return l ? { nodes: l.nodes.length, closed: l.closed, fill: l.fill } : null;
});
check('star inserts as a closed 10-node path', !!star && star.nodes === 10 && star.closed === true, JSON.stringify(star));

const pixels = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let filled = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) filled += 1;
  return filled;
});
check('the star paints real pixels', pixels > 10000, `${pixels} px`);

await page.evaluate(() => document.querySelector('[data-shape="heart"]').click());
await new Promise((r) => setTimeout(r, 500));
const count = await page.evaluate(() => window.__pixexls.store.doc.layers.filter((l) => l.type === 'path').length);
check('a second preset adds another path layer', count === 2, `${count} paths`);

const svg = await page.evaluate(async () => {
  const mod = await import('./js/engines/svg-writer.js');
  const text = mod.buildSvg(window.__pixexls.store.doc);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  return doc.querySelectorAll('path').length;
});
check('both shapes export as SVG paths', svg === 2, `${svg} paths`);

await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => window.__pixexls.store.doc.layers.filter((l) => l.type === 'path').length);
check('inserted shapes survive reload', restored === 2, `${restored} paths`);

check('no console/page errors in shape-library pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results9.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
