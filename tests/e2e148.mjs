// Clip-to-layer E2E: a raster layer clipped to a vector shape keeps only the pixels the shape
// covers, follows the shape when it moves, and clearing the clip brings the whole layer back.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile148-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

const setup = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  // The clip shape sits under the artwork (the everyday clipping-mask order): a red block on top of
  // a circle, clipped to that circle.
  s.addLayer('shape', { shape: 'ellipse', x: 200, y: 200, w: 200, h: 200, fill: '#d92b2b' });
  const circle = s.doc.layers[0];
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 400, h: 400, fill: '#d92b2b', radius: 0 });
  const rect = s.doc.layers[1];
  const red = ee.flatten(s.doc, { scale: 1 });
  s.doc.activeLayerId = rect.id;
  const res = s.setLayerClip(circle.id);
  const withClip = ee.flatten(s.doc, { scale: 1 });
  const count = (cv, test) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (test(d[i], d[i + 1], d[i + 2], d[i + 3])) n += 1; return n; };
  const isRed = (r, g, b, a) => a > 8 && r > 150 && g < 90 && b < 90;
  const redBefore = count(red, isRed);
  const redAfter = count(withClip, isRed);
  return {
    res, clipTo: rect.clipTo, redBefore, redAfter,
    centre: [withClip.getContext('2d').getImageData(300, 300, 1, 1).data[0]],
    corner: [...withClip.getContext('2d').getImageData(120, 120, 1, 1).data],
    circleId: circle.id
  };
});
check('القص بيتسجل على الطبقة', setup.res.ok === true && setup.clipTo === setup.circleId, JSON.stringify(setup.res));
check('قبل القص الرسم كله ظاهر', setup.redBefore > 150000, `${setup.redBefore} بكسل أحمر`);
const circleArea = Math.PI * 100 * 100;
check('وبعد القص بيفضل اللي جوه الدايره بس', Math.abs(setup.redAfter - circleArea) / circleArea < 0.06, `${setup.redAfter} مقابل ${Math.round(circleArea)} (≈ دائرة نصف قطرها ١٠٠)`);
check('الركن اللي برّه الدايره بقى فاضي', setup.corner.join(',') === '255,255,255,255', setup.corner.join(','));

const moved = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const circle = s.doc.layers[0];
  circle.x = 100; circle.y = 100; circle.w = 120; circle.h = 120;
  const cv = ee.flatten(s.doc, { scale: 1 });
  const px = (x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data];
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8 && d[i] > 150 && d[i + 1] < 90) n += 1;
  return { inside: px(150, 150), oldCentre: px(300, 300), red: n };
});
check('لو الشكل اتحرك القص بيتبعه', moved.inside[0] > 150 && moved.oldCentre.join(',') === '255,255,255,255', `جوه ${moved.inside.slice(0, 3).join(',')} · القديم ${moved.oldCentre.slice(0, 3).join(',')}`);
check('ومساحته بقت مساحة الدايره الصغيرة', Math.abs(moved.red - Math.PI * 60 * 60) / (Math.PI * 3600) < 0.08, `${moved.red} مقابل ${Math.round(Math.PI * 3600)}`);

const cleared = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const res = s.setLayerClip(null);
  const cv = ee.flatten(s.doc, { scale: 1 });
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8 && d[i] > 150 && d[i + 1] < 90) n += 1;
  return { res, clipTo: s.doc.layers[1].clipTo ?? null, red: n };
});
check('«شيل القص» بيرجّع الطبقة كاملة', cleared.res.ok === true && cleared.clipTo === null && cleared.red > 150000, `${cleared.red} بكسل أحمر`);

const below = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.activeLayerId = s.doc.layers[1].id;
  const res = s.clipToLayerBelow();
  return { res, clipTo: s.doc.layers[1].clipTo, belowId: s.doc.layers[0].id };
});
check('«قص للطبقة اللي تحتها» بيشتغل', below.res.ok === true && below.clipTo === below.belowId, JSON.stringify(below.res));
const noBelow = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.activeLayerId = s.doc.layers[0].id;
  return s.clipToLayerBelow();
});
check('ومن غير طبقة تحت بيرفض بوضوح', noBelow.ok === false && noBelow.reason === 'noLayerBelow', JSON.stringify(noBelow));

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('shape', { shape: 'ellipse', x: 150, y: 150, w: 100, h: 100, fill: '#000000' });
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 200, h: 200, fill: '#d92b2b', radius: 0 });
  s.doc.activeLayerId = s.doc.layers[1].id;
  s.selectedLayerIds = [s.doc.layers[0].id, s.doc.layers[1].id];
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const chips = [...document.querySelectorAll('[data-clip]')].map((b) => b.dataset.clip);
  const btn = document.querySelector('[data-clip="below"]');
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 300));
  return { chips, clipTo: s.doc.layers[1].clipTo, belowId: s.doc.layers[0].id };
});
check('الأزرار في لوحة الطبقات وبتقص فعلًا', ui.chips.join(',') === 'below,clear' && ui.clipTo === ui.belowId, ui.chips.join(','));

const saved = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const de = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  s.setLayerClip(s.doc.layers[0].id);
  const snap = de.modelDoc(s.doc);
  const back = de.validateDocument(JSON.parse(JSON.stringify(snap)));
  const kept = back.layers.find((l) => l.id === s.doc.layers[1].id)?.clipTo || null;
  return { snap: snap.layers[1].clipTo || null, loaded: kept };
});
check('القص بيتحفظ في المشروع وبيرجع', saved.snap === saved.loaded && !!saved.loaded, `${saved.snap} → ${saved.loaded}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
