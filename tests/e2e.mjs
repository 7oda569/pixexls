// Real end-to-end test: drives the app in headless Chrome at a phone viewport.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = [];
const errors = [];

function check(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile-'))
});
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(BASE + '/index.html', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

const booted = await page.evaluate(() => !!window.__pixexls?.store?.doc);
check('app boots with a document', booted, booted ? '' : 'no doc');

async function canvasBox() {
  return page.evaluate(() => {
    const r = document.getElementById('canvas-wrap').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
}
async function tap(x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 150));
}
async function drag(x1, y1, x2, y2, steps = 12) {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps);
    await new Promise((r) => setTimeout(r, 12));
  }
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 180));
}

await page.screenshot({ path: `${SHOTS}/01-boot.png` });

let box = await canvasBox();
const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
await drag(cx - 70, cy - 40, cx + 70, cy + 40, 16);
let ops = await page.evaluate(() => window.__pixexls.store.active?.ops?.length ?? -1);
check('brush paints a stroke op', ops === 1, `ops=${ops}`);
await page.screenshot({ path: `${SHOTS}/02-brush.png` });

await page.click('#btn-undo');
ops = await page.evaluate(() => window.__pixexls.store.active?.ops?.length ?? -1);
check('undo removes the stroke', ops === 0, `ops=${ops}`);
await page.click('#btn-redo');
ops = await page.evaluate(() => window.__pixexls.store.active?.ops?.length ?? -1);
check('redo restores the stroke', ops === 1, `ops=${ops}`);

await page.click('[data-tool="eraser"]');
await drag(cx - 20, cy - 10, cx + 20, cy + 10, 8);
const eraserOps = await page.evaluate(() => window.__pixexls.store.active.ops.map((o) => o.type));
check('eraser adds an eraser op', eraserOps.includes('eraser'), eraserOps.join(','));

// selection work in document coordinates so the check does not depend on the zoom level
const toClient = (dx, dy) => page.evaluate(([dx, dy]) => {
  const v = window.__pixexls.view;
  const r = v.wrap.getBoundingClientRect();
  const z = window.__pixexls.store.view.zoom;
  return [r.left + dx * z, r.top + dy * z];
}, [dx, dy]);

await page.click('[data-tool="select-rect"]');
const selA = await toClient(40, 40);
const selB = await toClient(240, 240);
await drag(selA[0], selA[1], selB[0], selB[1], 8);
const selActive = await page.evaluate(() => window.__pixexls.store.selection.active);
check('rectangle selection is active', selActive === true);
await page.click('[data-tool="brush"]');
const paintA = await toClient(60, 60);
const paintB = await toClient(200, 200);
await drag(paintA[0], paintA[1], paintB[0], paintB[1], 6);
const clipped = await page.evaluate(() => {
  const { store, view } = window.__pixexls;
  const ctx = view.vctx;
  const inside = ctx.getImageData(120, 120, 1, 1).data[3];
  const outside = ctx.getImageData(600, 600, 1, 1).data[3];
  return { inside, outside, ops: store.active.ops.length };
});
check('brush is clipped to the selection', clipped.inside > 0 && clipped.outside === 0, JSON.stringify(clipped));
await page.evaluate(() => window.__pixexls.store.deselect());

await page.click('[data-tool="text"]');
await tap(box.x + box.w / 2, box.y + box.h / 2 + 120);
await new Promise((r) => setTimeout(r, 400));
const sheetOpen = await page.evaluate(() => !document.getElementById('sheet').hidden);
check('tapping with the text tool opens the text panel', sheetOpen);
await page.evaluate(() => {
  const ta = document.querySelector('#txt-value');
  if (!ta) return;
  ta.value = 'بيكسيلز للتصميم';
  ta.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const textLayer = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.type === 'text');
  return l ? { text: l.text, dir: l.direction, font: l.font } : null;
});
check('Arabic text layer holds RTL content', !!textLayer && textLayer.text === 'بيكسيلز للتصميم' && textLayer.dir === 'rtl', JSON.stringify(textLayer));
await page.screenshot({ path: `${SHOTS}/03-text.png` });
await page.click('#sheet-close');

await page.click('[data-tool="shape"]');
await drag(box.x + 40, box.y + 300, box.x + 160, box.y + 380, 8);
const shapeLayer = await page.evaluate(() => window.__pixexls.store.doc.layers.find((l) => l.type === 'shape') || null);
check('shape tool creates a shape layer', !!shapeLayer, shapeLayer ? `${shapeLayer.w}x${shapeLayer.h}` : 'none');

await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.setActiveLayer(store.doc.layers.find((l) => l.type === 'raster').id);
  store.toolSettings.brush.color = '#ff0000';
});
await page.click('[data-tool="brush"]');
await drag(box.x + 100, box.y + 150, box.x + 160, box.y + 150, 6);
await page.click('[data-tool="eyedropper"]');
await tap(box.x + 130, box.y + 150);
const picked = await page.evaluate(() => window.__pixexls.store.toolSettings.brush.color);
check('eyedropper picks the painted colour', picked === '#ff0000', picked);

await page.click('[data-tool="brush"]');
await page.evaluate(() => window.__pixexls.ui.openSheet('adjust'));
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const r = document.querySelector('#adj-contrast');
  r.value = 40;
  r.dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const contrast = await page.evaluate(() => window.__pixexls.store.active.adjust.contrast);
check('contrast adjustment applies to the active layer', contrast === 40, `contrast=${contrast}`);
const curveExists = await page.evaluate(() => !!document.querySelector('#curves-canvas'));
check('curves editor renders', curveExists);
await page.screenshot({ path: `${SHOTS}/04-adjust.png` });
await page.click('#sheet-close');

await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 400));
const layerCount = await page.evaluate(() => document.querySelectorAll('.layer-item').length);
const docLayerCount = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('layers panel lists every layer', layerCount === docLayerCount, `${layerCount}/${docLayerCount}`);
await page.screenshot({ path: `${SHOTS}/05-layers.png` });
await page.evaluate(() => document.querySelector('.layer-item [data-act="visible"]').click());
await new Promise((r) => setTimeout(r, 300));
const hidden = await page.evaluate(() => window.__pixexls.store.doc.layers.some((l) => !l.visible));
check('visibility toggle hides a layer', hidden);
await page.evaluate(() => { window.__pixexls.store.doc.layers.forEach((l) => { l.visible = true; }); window.__pixexls.bus.emit('doc:changed'); });
await page.click('#sheet-close');

await page.evaluate(() => window.__pixexls.ui.openSheet('transform'));
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const r = document.querySelector('#tr-rot');
  r.value = 30;
  r.dispatchEvent(new Event('input', { bubbles: true }));
});
const rot = await page.evaluate(() => window.__pixexls.store.active.rotation);
check('rotation control rotates the layer', rot === 30, `rot=${rot}`);
await page.click('#sheet-close');

const exportInfo = await page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const png = await mod.exportImage(window.__pixexls.store.doc, 'png');
  const jpg = await mod.exportImage(window.__pixexls.store.doc, 'jpg', 0.8);
  return { png: png.blob.size, jpg: jpg.blob.size, pngName: png.fileName, jpgName: jpg.fileName };
});
check('PNG export produces bytes', exportInfo.png > 1000, `${exportInfo.png} bytes ${exportInfo.pngName}`);
check('JPG export produces bytes', exportInfo.jpg > 1000, `${exportInfo.jpg} bytes ${exportInfo.jpgName}`);

await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 600));
const savedId = await page.evaluate(() => window.__pixexls.store.doc.id);
const savedLayerCount = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => ({
  id: window.__pixexls?.store?.doc?.id,
  layers: window.__pixexls?.store?.doc?.layers?.length,
  text: window.__pixexls?.store?.doc?.layers?.find((l) => l.type === 'text')?.text
}));
check('project restores from IndexedDB after reload', restored.id === savedId && restored.layers === savedLayerCount, JSON.stringify(restored));

await page.click('#btn-lang');
await new Promise((r) => setTimeout(r, 400));
const langState = await page.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang }));
check('language toggle switches to English/LTR', langState.dir === 'ltr' && langState.lang === 'en', JSON.stringify(langState));
await page.screenshot({ path: `${SHOTS}/06-english.png` });
await page.click('#btn-lang');

const zoomBefore = await page.evaluate(() => window.__pixexls.store.view.zoom);
await page.click('#btn-zoom-in');
const zoomAfter = await page.evaluate(() => window.__pixexls.store.view.zoom);
check('zoom in changes the view scale', zoomAfter > zoomBefore, `${zoomBefore.toFixed(2)} → ${zoomAfter.toFixed(2)}`);
await page.click('#btn-zoom-fit');

await page.click('#btn-menu');
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => window.__pixexls.ui.openNewDocModal());
await new Promise((r) => setTimeout(r, 300));
const modalOpen = await page.evaluate(() => !document.getElementById('newdoc-modal').hidden);
check('new document dialog opens', modalOpen);
await page.screenshot({ path: `${SHOTS}/07-newdoc.png` });
await page.evaluate(() => {
  document.querySelector('[data-preset="ig-story"]').click();
  document.querySelector('#nd-create').click();
});
await new Promise((r) => setTimeout(r, 900));
const newDoc = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, layers: window.__pixexls.store.doc.layers.length }));
check('new document uses the chosen preset', newDoc.w === 1080 && newDoc.h === 1920, JSON.stringify(newDoc));
await page.screenshot({ path: `${SHOTS}/08-story.png` });

check('no console/page errors during the run', errors.length === 0, errors.slice(0, 5).join(' | '));

fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
