// Crop-to-artwork E2E: the canvas becomes the box that actually holds the layers (plus an optional
// margin), hidden layers are ignored, and an empty design is refused with a reason.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile182-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const cropped = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const a = s.addLayer('shape');
  s.updateLayer(a.id, { name: 'A', x: 100, y: 150, w: 200, h: 100 }, { coalesce: false });
  const b = s.addLayer('shape');
  s.updateLayer(b.id, { name: 'B', x: 500, y: 400, w: 120, h: 80 }, { coalesce: false });
  const hidden = s.addLayer('shape');
  s.updateLayer(hidden.id, { name: 'مخفي', x: 900, y: 900, w: 100, h: 100, visible: false }, { coalesce: false });
  const before = { w: s.doc.width, h: s.doc.height, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
  const res = s.cropCanvasToArtwork();
  const after = { w: s.doc.width, h: s.doc.height, a: { x: s.doc.layers.find((l) => l.id === a.id).x, y: s.doc.layers.find((l) => l.id === a.id).y } };
  s.undo();
  const undone = { w: s.doc.width, h: s.doc.height };
  const padded = s.cropCanvasToArtwork({ padding: 20 });
  const paddedSize = { w: s.doc.width, h: s.doc.height };
  return { before, res, after, undone, paddedSize, paddedOk: padded.ok };
});
check('القص على الرسم نجح', cropped.res.ok === true, JSON.stringify(cropped.res.box || {}));
check('المقاس بقى من ١٠٠,١٥٠ لـ٦٢٠,٤٨٠', cropped.after.w === 520 && cropped.after.h === 330, `${cropped.after.w}×${cropped.after.h}`);
check('الطبقة الأولى بقت في ٠,٠ (الرسم في مكانه)', cropped.after.a.x === 0 && cropped.after.a.y === 0, `${cropped.after.a.x},${cropped.after.a.y}`);
check('الطبقة المخفية ما حسبتش', cropped.after.w === 520, 'لو حسبت كانت بقت 900+');
check('التراجع رجّع المقاس', cropped.undone.w === cropped.before.w, String(cropped.undone.w));
check('الهامش بيزوّد ٢٠ من كل ناحية', cropped.paddedOk === true && cropped.paddedSize.w === 560 && cropped.paddedSize.h === 370, `${cropped.paddedSize.w}×${cropped.paddedSize.h}`);

const empty = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  for (const layer of [...s.doc.layers]) s.deleteLayer(layer.id);
  const res = s.cropCanvasToArtwork();
  window.__pixexls.ui.openSheet('doc');
  await new Promise((r) => setTimeout(r, 600));
  const btn = document.querySelector('#doc-crop-art');
  return { reason: res.reason, hasBtn: !!btn, label: btn?.textContent?.trim() || '' };
});
check('مستند فاضي بيرفض بسبب واضح', empty.reason === 'noArtwork', empty.reason);
check('وفي زرار «اقصص على الرسم» في الشيت', empty.hasBtn === true, empty.label);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
