// Trim-to-content E2E: a raster layer with a transparent margin shrinks to its ink and stays in
// exactly the same place on the canvas; a tight layer and a non-raster layer are refused clearly.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile174-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const trimmed = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // a 400×400 layer whose only ink is a 60×40 block at (100,120)
  const src = document.createElement('canvas');
  src.width = 400; src.height = 400;
  const g = src.getContext('2d');
  g.fillStyle = '#ff3366';
  g.fillRect(100, 120, 60, 40);
  const layer = s.addImageLayer(src.toDataURL('image/png'), 400, 400, 'بهامامش');
  s.setActiveLayer(layer.id);
  s.updateLayer(layer.id, { x: 200, y: 300 }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 400));
  const before = { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
  const res = s.trimLayerToContent(layer.id);
  await new Promise((r) => setTimeout(r, 400));
  const after = s.doc.layers.find((l) => l.id === layer.id);
  const render = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const bmp = render.layerBitmap(after);
  return {
    ok: res.ok, changed: res.changed, before,
    after: { x: after.x, y: after.y, w: after.w, h: after.h },
    bitmap: { w: bmp?.width, h: bmp?.height },
    reason: res.reason || ''
  };
});
check('القص نجح', trimmed.ok === true && trimmed.changed === true, trimmed.reason);
check('المقاس بقى على قد الرسم (٦٠×٤٠)', trimmed.after.w === 60 && trimmed.after.h === 40, `${trimmed.after.w}×${trimmed.after.h}`);
check('المكان اتعوّض صح (الرسم فضل في نفس مكانه)', trimmed.after.x === trimmed.before.x + 100 && trimmed.after.y === trimmed.before.y + 120, `${trimmed.before.x},${trimmed.before.y} → ${trimmed.after.x},${trimmed.after.y}`);
check('والبتماب الجديد على قد الرسم', trimmed.bitmap.w === 60 && trimmed.bitmap.h === 40, `${trimmed.bitmap.w}×${trimmed.bitmap.h}`);

const again = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.name === 'بهامامش');
  const second = s.trimLayerToContent(layer.id);
  const text = s.addLayer('text');
  const onText = s.trimLayerToContent(text.id);
  const empty = s.addLayer('raster');
  const onEmpty = s.trimLayerToContent(empty.id);
  return { secondChanged: second.changed, secondOk: second.ok, textReason: onText.reason, emptyReason: onEmpty.reason };
});
check('القص التاني مفيش فيه حاجة يتشال', again.secondOk === true && again.secondChanged === false, String(again.secondChanged));
check('طبقة نص بترفض بسبب واضح', again.textReason === 'rasterOnly', again.textReason);
check('طبقة فاضية بترفض بسبب واضح', again.emptyReason === 'noPixels', again.emptyReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.name === 'بهامامش');
  s.setActiveLayer(layer.id);
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const btn = document.querySelector('#layer-trim');
  const hasRasterize = !!document.querySelector('#layer-rasterize');
  return { has: !!btn, label: btn?.textContent?.trim() || '', hasRasterize };
});
check('في زرار «اقصص على الرسم» للطبقة النقطية', ui.has === true, ui.label);
check('وزرار التحويل لصورة مخفي عنها', ui.hasRasterize === false, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
