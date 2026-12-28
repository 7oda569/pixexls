// Phase 2e E2E: Smart Objects — shared source, replace updates every linked copy.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile7-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(() => { document.querySelector('input[type=file]').id = 'import-input'; });
const input = await page.$('#import-input');
await input.uploadFile('/workspace/pixexls/tests/fixture3.png');
await new Promise((r) => setTimeout(r, 1000));

const made = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.ops?.some((o) => o.type === 'image'));
  const res = store.makeSmart(layer.id);
  return { ok: res.ok, smartId: store.doc.layers.find((l) => l.id === layer.id).smartId, registry: Object.keys(store.doc.smartObjects || {}).length };
});
check('image layer converts to a Smart Object', made.ok && !!made.smartId && made.registry === 1, JSON.stringify(made));

const dup = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.smartId);
  const copy = store.duplicateLayerById(layer.id);
  copy.x = 40; copy.y = 40; copy.scaleX = 1; copy.scaleY = 1;
  store.commit('dup-move');
  return { copies: store.doc.layers.filter((l) => l.smartId === layer.smartId).length, smartId: layer.smartId };
});
check('duplicating keeps the same smart source', dup.copies === 2, JSON.stringify(dup));

const replaced = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.smartId);
  // a solid magenta source proves the swap reached both copies
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#ff00ff'; ctx.fillRect(0, 0, 200, 200);
  const res = store.replaceSmart(layer.id, c.toDataURL('image/png'), 200, 200);
  await new Promise((r) => setTimeout(r, 500));
  const { view } = window.__pixexls;
  const layers = store.doc.layers.filter((l) => l.smartId);
  const sample = layers.map((l) => {
    const x = Math.round(l.x + l.w / 2), y = Math.round(l.y + l.h / 2);
    const d = view.vctx.getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  });
  return { touched: res.touched, sample, srcs: layers.map((l) => l.ops.find((o) => o.type === 'image').src.slice(0, 30)) };
});
check('replace hits every linked copy', replaced.touched === 2 && replaced.srcs.every((s) => s.includes('image/png')), JSON.stringify(replaced.touched));
check('both copies now paint the new magenta source',
  replaced.sample.length === 2 && replaced.sample.every((px) => px[0] > 200 && px[1] < 60 && px[2] > 200),
  JSON.stringify(replaced.sample));
await page.screenshot({ path: `${SHOTS}/60-smart.png` });

const reset = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.smartId);
  layer.scaleX = 2; layer.rotation = 20; store.commit('scale');
  const res = store.resetSmart(layer.id);
  const after = store.doc.layers.find((l) => l.id === layer.id);
  return { ok: res.ok, scale: after.scaleX, rotation: after.rotation };
});
check('reset transform restores scale and rotation', reset.ok && reset.scale === 1 && reset.rotation === 0, JSON.stringify(reset));

await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return {
    smartLayers: store.doc.layers.filter((l) => l.smartId).length,
    registry: Object.keys(store.doc.smartObjects || {}).length
  };
});
check('smart links survive save + reload', restored.smartLayers === 2 && restored.registry === 1, JSON.stringify(restored));

check('no console/page errors in smart pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results7.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
