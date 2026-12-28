// Crop-to-selection E2E: the canvas becomes exactly the selection, every layer keeps its artwork
// in place, and undo brings the old canvas back.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile178-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const cropped = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const a = s.addLayer('text');
  s.updateLayer(a.id, { name: 'عنوان', x: 100, y: 120 }, { coalesce: false });
  const b = s.addLayer('shape');
  s.updateLayer(b.id, { name: 'شكل', x: 400, y: 500 }, { coalesce: false });
  const before = { w: s.doc.width, h: s.doc.height, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
  const res = s.cropCanvasTo({ x: 50, y: 60, w: 400, h: 300 });
  const after = {
    w: s.doc.width, h: s.doc.height,
    a: { x: s.doc.layers.find((l) => l.id === a.id).x, y: s.doc.layers.find((l) => l.id === a.id).y },
    b: { x: s.doc.layers.find((l) => l.id === b.id).x, y: s.doc.layers.find((l) => l.id === b.id).y }
  };
  s.undo();
  const undone = { w: s.doc.width, h: s.doc.height, a: { x: s.doc.layers.find((l) => l.id === a.id).x, y: s.doc.layers.find((l) => l.id === a.id).y } };
  const again = s.cropCanvasTo({ x: 0, y: 0, w: before.w, h: before.h });
  const tooSmall = s.cropCanvasTo({ x: before.w - 5, y: 0, w: 400, h: 400 });
  return { before, res, after, undone, againReason: again.reason, tooSmallReason: tooSmall.reason };
});
check('القص نجح', cropped.res.ok === true, JSON.stringify(cropped.res));
check('مقاس المستند بقى على قد التحديد', cropped.after.w === 400 && cropped.after.h === 300, `${cropped.after.w}×${cropped.after.h}`);
check('الطبقات اتحركت بالفرق بس (الرسم في مكانه)', cropped.after.a.x === cropped.before.a.x - 50 && cropped.after.a.y === cropped.before.a.y - 60, `${cropped.before.a.x},${cropped.before.a.y} → ${cropped.after.a.x},${cropped.after.a.y}`);
check('والتانية كذلك', cropped.after.b.x === cropped.before.b.x - 50 && cropped.after.b.y === cropped.before.b.y - 60, `${cropped.before.b.x},${cropped.before.b.y} → ${cropped.after.b.x},${cropped.after.b.y}`);
check('التراجع رجّع المقاس والمكان', cropped.undone.w === cropped.before.w && cropped.undone.a.x === cropped.before.a.x, `${cropped.undone.w} · ${cropped.undone.a.x}`);
check('نفس المقاس بيرفض بسبب واضح', cropped.againReason === 'sameRect', cropped.againReason);
check('تحديد أصغر من ١٦ بكسل بيرفض', cropped.tooSmallReason === 'tooSmall', cropped.tooSmallReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const toasts = [];
  const realToast = s.bus.emit.bind(s.bus);
  s.bus.on('toast', (msg) => toasts.push(String(msg)));
  window.__pixexls.ui.openSheet('doc');
  await new Promise((r) => setTimeout(r, 600));
  const btn = document.querySelector('#doc-crop-sel');
  if (!btn) return { has: false };
  btn.click();
  await new Promise((r) => setTimeout(r, 250));
  const withoutSelection = toasts[toasts.length - 1] || '';
  // now with a real rectangular selection
  s.selection.active = true;
  s.selection.mode = 'rect';
  s.selection.bounds = { x: 10, y: 20, w: 300, h: 200 };
  const beforeSize = { w: s.doc.width, h: s.doc.height };
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  return { has: true, label: btn.textContent.trim(), withoutSelection, after: { w: s.doc.width, h: s.doc.height }, beforeSize, toast: toasts[toasts.length - 1] || '' };
});
check('في زرار «اقصص المستند على التحديد»', ui.has === true, ui.label);
check('من غير تحديد بيقول للمستخدم يعمل تحديد', ui.withoutSelection === 'cropNeedsSelection', ui.withoutSelection);
check('ومع تحديد حقيقي المستند بيتقصّ', ui.after.w === 300 && ui.after.h === 200, `${ui.beforeSize.w}×${ui.beforeSize.h} → ${ui.after.w}×${ui.after.h}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
