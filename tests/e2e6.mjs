// Phase 2d E2E: inline text styling (runs) — bold/colour/size on part of the text.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile6-'))
});
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

// create a text layer through the store, then open the text panel
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.addLayer('text', { text: 'PIXEXLS تصميم عربي', size: 90, color: '#ffffff', x: 80, y: 420, w: 900 });
  layer.direction = 'rtl';
  store.commit('text-fixture');
  window.__textId = layer.id;
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => window.__pixexls.ui.openSheet('text'));
await new Promise((r) => setTimeout(r, 400));

// select "PIXEXLS" (first 7 characters) and make it bold + red
const applied = await page.evaluate(() => {
  const ta = document.querySelector('#txt-value');
  ta.focus();
  ta.setSelectionRange(0, 7);
  document.querySelector('#run-bold').click();
  const ta2 = document.querySelector('#txt-value');
  ta2.focus();
  ta2.setSelectionRange(0, 7);
  document.querySelector('#run-color').value = '#ff3366';
  document.querySelector('#run-size').value = '70';
  document.querySelector('#run-apply').click();
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  return layer.runs;
});
check('bold applies a run over the selection', applied.some((r) => r.start === 0 && r.end === 7 && r.bold === true), JSON.stringify(applied));
check('colour and size apply over the same range', applied.some((r) => r.start === 0 && r.end === 7 && r.color === '#ff3366' && r.size === 70), JSON.stringify(applied));

// segments and layout reflect the runs
const layout = await page.evaluate(async () => {
  const mod = await import('./js/engines/text-engine.js');
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  const segs = mod.parseSegments(layer);
  const rich = mod.layoutRich(layer);
  return {
    segments: segs.map((s) => ({ text: s.text, bold: s.bold, color: s.color, size: s.size })),
    lines: rich.lines.length
  };
});
check('text splits into styled segments', layout.segments.length >= 2 && layout.segments[0].bold === true,
  JSON.stringify(layout.segments.slice(0, 3)));

// the styled pixels really render in the new colour
const pixels = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  const layer = store.doc.layers.find((l) => l.type === 'text');
  const img = view.vctx.getImageData(Math.round(layer.x), Math.round(layer.y), Math.min(layer.w, 900), Math.min(layer.h, 400)).data;
  let red = 0, white = 0;
  for (let i = 0; i < img.length; i += 4) {
    if (img[i + 3] < 40) continue;
    if (img[i] > 180 && img[i + 1] < 120) red += 1;
    else if (img[i] > 200 && img[i + 1] > 200 && img[i + 2] > 200) white += 1;
  }
  return { red, white };
});
check('styled run paints in its own colour while the rest stays white', pixels.red > 200 && pixels.white > 200, JSON.stringify(pixels));
await page.screenshot({ path: `${SHOTS}/50-inline-text.png` });

// undo removes the run
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 300));
const afterUndo = await page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  return (layer.runs || []).length;
});
check('undo reverts the last inline style', afterUndo === 1, `runs=${afterUndo}`);
await page.click('#btn-redo');
await new Promise((r) => setTimeout(r, 300));

// clear formatting
const cleared = await page.evaluate(() => {
  window.__pixexls.store.clearTextRuns({});
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  return (layer.runs || []).length;
});
check('clear formatting removes every run', cleared === 0, `runs=${cleared}`);
await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 300));

// persistence
await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => {
  const layer = window.__pixexls.store.doc.layers.find((l) => l.type === 'text');
  return layer ? layer.runs : null;
});
check('inline runs survive save + reload', Array.isArray(restored) && restored.length >= 1 && restored[0].bold === true && restored[0].color === '#ff3366', JSON.stringify(restored));

check('no console/page errors in inline-text pass', errors.length === 0, errors.slice(0, 4).join(' | '));

fs.writeFileSync(`${SHOTS}/results6.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
