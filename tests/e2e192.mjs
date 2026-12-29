// The model on a hard background: the same subject dropped on a real, busy UI screenshot
// (text, panels, icons) instead of a clean gradient. Same ground truth, same measurement.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile192-')), protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1000);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const blob = await (await fetch('./tests/fixtures/mobile-layers-121.png')).blob();
  const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(blob); });
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const W = 640, H = 640;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, W, H);                       // busy UI background
  const cx = 320, cy = 320, r = 150;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 26; g.shadowOffsetY = 8;
  g.fillStyle = '#e8503a';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath(); g.arc(cx - 40, cy - 45, 34, 0, Math.PI * 2); g.fill();
  const layer = store.addImageLayer(cv.toDataURL('image/png'), W, H, 'شكل على خلفية معقدة');
  return { id: layer.id, w: W, h: H, cx, cy, r };
});
check('صورة على خلفية معقدة جاهزة', setup.w === 640, `${setup.w}×${setup.h}`);

const run = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const t0 = performance.now();
  const r = await store.removeBackgroundWithModel({});
  return { ok: r.ok, ms: r.ms, wall: Math.round(performance.now() - t0), reason: r.reason || '' };
});
check('الموديل اشتغل على الخلفية المعقدة', run.ok === true, run.ok ? `${run.ms}ms` : run.reason);

const q = await page.evaluate(async ({ cx, cy, r }) => {
  const { store } = window.__pixexls;
  const src = store.active.mask.ops[0].src;
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const scale = cv.width / 640;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (let y = 0; y < cv.height; y += 1) {
    for (let x = 0; x < cv.width; x += 1) {
      const hidden = d[(y * cv.width + x) * 4 + 3] > 127;
      const subject = Math.hypot(x / scale - cx, y / scale - cy) <= r;
      if (hidden && !subject) tp += 1;
      else if (hidden && subject) fp += 1;
      else if (!hidden && !subject) fn += 1;
      else tn += 1;
    }
  }
  return {
    precision: +(tp / Math.max(1, tp + fp)).toFixed(3),
    recall: +(tp / Math.max(1, tp + fn)).toFixed(3),
    tp, fp, fn, tn, w: cv.width
  };
}, setup);
console.log(`\nخلفية معقدة: precision ${q.precision} · recall ${q.recall} (tp ${q.tp} · fp ${q.fp} · fn ${q.fn}) · ماسك ${q.w}px · ${run.ms}ms`);
check('الخلفية المعقدة اتشالت (recall ≥ 0.90)', q.recall >= 0.90, String(q.recall));
check('والشكل فضل (precision ≥ 0.90)', q.precision >= 0.90, String(q.precision));
check('الزمن في حدود الموبايل', run.ms < 8000, `${run.ms}ms`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/downloads/bg-model-hard-136.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
