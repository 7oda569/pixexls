// Bring-to-front / send-to-back E2E: the order of the stack changes, the relative order of the
// moved layers is kept, one undo step, and the canvas actually paints them in the new order.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile180-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const order = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const names = () => s.doc.layers.map((l) => l.name);
  const a = s.addLayer('shape'); s.updateLayer(a.id, { name: 'A' }, { coalesce: false });
  const b = s.addLayer('shape'); s.updateLayer(b.id, { name: 'B' }, { coalesce: false });
  const c = s.addLayer('shape'); s.updateLayer(c.id, { name: 'C' }, { coalesce: false });
  const start = names();
  const toFront = s.moveLayersToEdge([b.id], 'front');
  const afterFront = names();
  s.undo();
  const afterUndo = names();
  const toBack = s.moveLayersToEdge([c.id], 'back');
  const afterBack = names();
  const multi = s.moveLayersToEdge([a.id, c.id], 'front');
  const afterMulti = names();
  const all = s.moveLayersToEdge(s.doc.layers.map((l) => l.id), 'front');
  const bad = s.moveLayersToEdge(['nope'], 'front');
  return {
    start, afterFront, afterUndo, afterBack, afterMulti, multiCount: multi.changed,
    allChanged: all.changed, badReason: bad.reason, frontChanged: toFront.changed, backChanged: toBack.changed
  };
});
check('الترتيب الابتدائي صح', order.start.slice(-3).join(',') === 'A,B,C', order.start.join(','));
check('«قدّم للكل» بتحط الطبقة فوق', order.afterFront.slice(-1)[0] === 'B' && order.frontChanged === 1, order.afterFront.join(','));
check('التراجع بيرجّع الترتيب', order.afterUndo.join(',') === order.start.join(','), order.afterUndo.join(','));
check('«ابعت للآخر» بتحط الطبقة تحت', order.afterBack[0] === 'C', order.afterBack.join(','));
check('أكتر من طبقة بتتنقل مع الحفاظ على ترتيبهم في الستاك', order.afterMulti.slice(-2).join(',') === 'C,A' && order.multiCount === 2, order.afterMulti.join(','));
check('نقل الكل مبيغيّرش حاجة', order.allChanged === 0, String(order.allChanged));
check('طبقة مش موجودة بترفض بوضوح', order.badReason === 'noLayer', order.badReason);

const paint = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // two overlapping squares: red then blue; blue on top paints the centre blue
  const mk = (color) => {
    const cv = document.createElement('canvas');
    cv.width = 200; cv.height = 200;
    const g = cv.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 200, 200);
    return cv.toDataURL('image/png');
  };
  const red = s.addImageLayer(mk('#ff0000'), 200, 200, 'red');
  s.updateLayer(red.id, { x: 400, y: 400 }, { coalesce: false });
  const blue = s.addImageLayer(mk('#0000ff'), 200, 200, 'blue');
  s.updateLayer(blue.id, { x: 440, y: 440 }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 400));
  const render = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const cv = document.createElement('canvas');
  cv.width = s.doc.width; cv.height = s.doc.height;
  render.renderDocument(s.doc, cv.getContext('2d'), { scale: 1 });
  const px = (x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
  const before = px(460, 460);
  s.moveLayersToEdge([red.id], 'front');
  await new Promise((r) => setTimeout(r, 300));
  const cv2 = document.createElement('canvas');
  cv2.width = s.doc.width; cv2.height = s.doc.height;
  render.renderDocument(s.doc, cv2.getContext('2d'), { scale: 1 });
  const after = [...cv2.getContext('2d').getImageData(460, 460, 1, 1).data].slice(0, 3);
  return { before, after };
});
check('قبل: الأزرق فوق (البكسل أزرق)', paint.before[2] > 200 && paint.before[0] < 60, paint.before.join(','));
check('بعد «قدّم للكل» الأحمر بقى فوق (البكسل أحمر)', paint.after[0] > 200 && paint.after[2] < 60, paint.after.join(','));

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setActiveLayer(s.doc.layers[0].id);
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const front = document.querySelector('#layers-front');
  const back = document.querySelector('#layers-back');
  if (!front || !back) return { has: false };
  const activeName = s.active.name;
  front.click();
  await new Promise((r) => setTimeout(r, 250));
  const last = s.doc.layers.slice(-1)[0].name;
  back.click();
  await new Promise((r) => setTimeout(r, 250));
  const first = s.doc.layers[0].name;
  return { has: true, frontLabel: front.textContent.trim(), backLabel: back.textContent.trim(), activeName, last, first };
});
check('في زرّين قدّم/ابعت في شيت الطبقات', ui.has === true, `${ui.frontLabel} · ${ui.backLabel}`);
check('والزرّين بيغيّروا الترتيب فعلاً', ui.last === ui.activeName && ui.first === ui.activeName, `${ui.last} · ${ui.first}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
