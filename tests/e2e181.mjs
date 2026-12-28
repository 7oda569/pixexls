// Layer flip E2E: the artwork really mirrors (checked on pixels), it stays in the same box, and a
// second flip brings it back.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile181-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const flipped = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const render = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  // a layer with ink only on its left half
  const cv = document.createElement('canvas');
  cv.width = 200; cv.height = 100;
  const g = cv.getContext('2d');
  g.fillStyle = '#00cc66';
  g.fillRect(0, 0, 60, 100);
  const layer = s.addImageLayer(cv.toDataURL('image/png'), 200, 100, 'نص-يسار');
  s.updateLayer(layer.id, { x: 400, y: 400 }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 400));
  const paint = () => {
    const out = document.createElement('canvas');
    out.width = s.doc.width; out.height = s.doc.height;
    render.renderDocument(s.doc, out.getContext('2d'), { scale: 1 });
    const at = (x, y) => [...out.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
    return { left: at(420, 440), right: at(560, 440) };
  };
  const before = paint();
  const box = { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
  const res = s.flipLayer(layer.id, 'h');
  await new Promise((r) => setTimeout(r, 200));
  const after = paint();
  const boxAfter = { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
  const twice = s.flipLayer(layer.id, 'h');
  await new Promise((r) => setTimeout(r, 200));
  const back = paint();
  const vertical = s.flipLayer(layer.id, 'v');
  return { before, after, back, box, boxAfter, res, twice, vertical, scaleX: layer.scaleX, scaleY: layer.scaleY };
});
const blank = (px) => px.every((v) => v === 0);
check('قبل القلب: الحبر على الشمال بس', flipped.before.left[1] > 150 && blank(flipped.before.right), `${flipped.before.left} · ${flipped.before.right}`);
check('بعد القلب الأفقي: الحبر بقى على اليمين', flipped.after.right[1] > 150 && blank(flipped.after.left), `${flipped.after.left} · ${flipped.after.right}`);
check('المقاس والمكان ما اتغيّروش', JSON.stringify(flipped.box) === JSON.stringify(flipped.boxAfter), JSON.stringify(flipped.boxAfter));
check('القلب التاني رجّع الأصل', flipped.back.left[1] > 150 && blank(flipped.back.right), `${flipped.back.left} · ${flipped.back.right}`);
check('القلب الرأسي بيقلب المحور التاني', flipped.vertical.scaleY < 0 && flipped.scaleX > 0, `sx=${flipped.scaleX} sy=${flipped.scaleY}`);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setActiveLayer(s.doc.layers[0].id);
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const h = document.querySelector('#layer-flip-h');
  const v = document.querySelector('#layer-flip-v');
  if (!h || !v) return { has: false };
  const before = { sx: s.active.scaleX, sy: s.active.scaleY };
  h.click();
  await new Promise((r) => setTimeout(r, 250));
  const afterH = s.active.scaleX;
  v.click();
  await new Promise((r) => setTimeout(r, 250));
  return { has: true, label: h.textContent.trim(), before: before.sx, afterH, afterV: s.active.scaleY };
});
check('في زرّين قلب في شيت الطبقات', ui.has === true, ui.label);
check('والزرّين بيقلبوا فعلاً', ui.afterH !== ui.before && ui.afterV < 0, `${ui.before} → ${ui.afterH} · sy=${ui.afterV}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
