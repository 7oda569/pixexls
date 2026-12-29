// On-device background removal with a real model: measured against a known ground truth
// (precision/recall of the hidden background), with cold and warm timings.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile191-')), protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1000);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const S = 320;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#20304a'); grad.addColorStop(1, '#7a6a3a');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  g.fillStyle = '#e8503a'; g.beginPath(); g.arc(160, 160, 80, 0, Math.PI * 2); g.fill();
  const layer = store.addImageLayer(cv.toDataURL('image/png'), S, S, 'شكل على خلفية');
  return { id: layer.id, w: S };
});
check('طبقة صورة جاهزة', setup.w === 320, String(setup.w));

// first run: cold (model + wasm load)
const cold = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const t0 = performance.now();
  const r = await store.removeBackgroundWithModel({});
  return { ok: r.ok, ms: r.ms, wall: Math.round(performance.now() - t0), reason: r.reason || '' };
});
check('الموديل اشتغل من غير أي سيرفر', cold.ok === true, cold.ok ? `${cold.ms}ms` : cold.reason);

const quality = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const layer = store.active;
  const mask = layer.mask;
  const src = mask && mask.ops && mask.ops[0] ? mask.ops[0].src : '';
  if (!src) return { ok: false };
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (let y = 0; y < cv.height; y += 1) {
    for (let x = 0; x < cv.width; x += 1) {
      const hidden = d[(y * cv.width + x) * 4 + 3] > 127;   // alpha = "remove this pixel"
      const background = Math.hypot(x - 160, y - 160) > 80; // ground truth
      if (hidden && background) tp += 1;
      else if (hidden && !background) fp += 1;
      else if (!hidden && background) fn += 1;
      else tn += 1;
    }
  }
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  let soft = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a > 25 && a < 230) soft += 1;
  }
  return { ok: true, precision: +precision.toFixed(3), recall: +recall.toFixed(3), tp, fp, fn, tn, soft, w: cv.width, h: cv.height };
});
console.log(`\nالماسك ${quality.w}×${quality.h} · precision ${quality.precision} · recall ${quality.recall} (tp ${quality.tp} · fp ${quality.fp} · fn ${quality.fn})`);
check('الخلفية اتشالت من بره الشكل (recall ≥ 0.95)', quality.ok && quality.recall >= 0.95, String(quality.recall));
check('والشكل نفسه فضل (precision ≥ 0.95)', quality.ok && quality.precision >= 0.95, String(quality.precision));
check('الحواف ناعمة (بكسلات انتقالية موجودة)', quality.soft > 200, `${quality.soft} بكسل`);

check('الماسك على مقاس الطبقة', quality.ok && quality.w === 320 && quality.h === 320, `${quality.w}×${quality.h}`);

// second run: warm (session already built)
const warm = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.undo();
  await new Promise((r) => setTimeout(r, 400));
  const r = await store.removeBackgroundWithModel({});
  return { ok: r.ok, ms: r.ms };
});
console.log(`بارد ${cold.ms}ms · ساخن ${warm.ms}ms`);
check('التشغيل الساخن أسرع من البارد', warm.ok && warm.ms < cold.ms, `${warm.ms} < ${cold.ms}`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(700);
await page.screenshot({ path: '/downloads/bg-model-135.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
