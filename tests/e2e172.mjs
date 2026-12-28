// Rasterize E2E: a text layer becomes pixels that look the same — same place, same size, ink on
// the canvas — and it stops being editable text. Raster/video layers refuse instead of vanishing.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile172-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const baked = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const render = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const inkOf = (layer) => {
    const bmp = render.layerBitmap(layer);
    if (!bmp) return 0;
    const d = bmp.getContext('2d').getImageData(0, 0, bmp.width, bmp.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 12) n += 1;
    return n;
  };
  const text = s.addLayer('text');
  s.updateLayer(text.id, { text: 'كلام عربي', size: 64, x: 80, y: 120 }, { coalesce: false });
  s.setActiveLayer(text.id);
  await new Promise((r) => setTimeout(r, 300));
  const beforeInk = inkOf(s.doc.layers.find((l) => l.id === text.id));
  const before = { x: text.x, y: text.y, w: text.w, h: text.h, type: text.type, name: text.name };
  const layersBefore = s.doc.layers.length;
  const res = s.rasterizeLayer(text.id);
  await new Promise((r) => setTimeout(r, 500)); // the image op decodes asynchronously
  const after = s.doc.layers.find((l) => l.id === res.id);
  const afterInk = after ? inkOf(after) : 0;
  const rasterAgain = s.rasterizeLayer(res.id);
  return {
    ok: res.ok, from: res.from, before, afterType: after?.type, afterX: after?.x, afterY: after?.y,
    afterW: after?.w, afterH: after?.h, beforeInk, afterInk,
    hasImageOp: (after?.ops || []).some((o) => o.type === 'image'),
    textGone: after?.text === undefined, sameCount: s.doc.layers.length, layersBefore,
    rasterAgain: rasterAgain.reason || 'ok'
  };
});
check('التحويل نجح وجاي من نص', baked.ok && baked.from === 'text', String(baked.from));
check('الطبقة بقت صورة فيها بكسلات', baked.afterType === 'raster' && baked.hasImageOp && baked.afterInk > 100, `${baked.afterInk} بكسل`);
check('والحبر قريب من الأصل (نفس الشكل)', baked.beforeInk > 100 && Math.abs(baked.afterInk - baked.beforeInk) / baked.beforeInk < 0.35, `${baked.beforeInk} → ${baked.afterInk}`);
check('المكان والمقاس زي ما هما', baked.afterX === baked.before.x && baked.afterY === baked.before.y && baked.afterW === baked.before.w && baked.afterH === baked.before.h, `${baked.before.x},${baked.before.y} · ${baked.before.w}×${baked.before.h}`);
check('والنص ما بقاش قابل للتعديل', baked.textGone === true, '');
check('عدد الطبقات ما اتغيّرش (استبدال مش إضافة)', baked.sameCount === baked.layersBefore, `${baked.layersBefore} → ${baked.sameCount}`);
check('تحويل صورة تاني بيرفض بسبب واضح', baked.rasterAgain === 'alreadyRaster', baked.rasterAgain);

const shapeAndUi = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const shape = s.addLayer('shape');
  s.setActiveLayer(shape.id);
  // the button shows for a live shape…
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  const hasButtonForShape = !!document.querySelector('#layer-rasterize');
  // …and disappears once the layer is pixels
  const res = s.rasterizeLayer(shape.id);
  await new Promise((r) => setTimeout(r, 400));
  window.__pixexls.ui.closeSheet();
  await new Promise((r) => setTimeout(r, 200));
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  const hiddenForRaster = document.querySelector('#layer-rasterize') === null;
  return { shapeOk: res.ok, shapeType: s.doc.layers.find((l) => l.id === res.id)?.type, hasButtonForShape, hiddenForRaster, activeType: s.active?.type };
});
check('الشكل كذلك بيتحوّل صورة', shapeAndUi.shapeOk && shapeAndUi.shapeType === 'raster', String(shapeAndUi.shapeType));
check('الزر ظاهر للشكل ومخفي للصورة', shapeAndUi.hasButtonForShape === true && shapeAndUi.hiddenForRaster === true, `active=${shapeAndUi.activeType}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
