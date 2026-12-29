import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(),'pxbg-')), protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0,300)));
page.on('console', (m) => { const t = m.text(); if (/error|Error/i.test(t)) console.log('LOG', t.slice(0,250)); });
await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
const out = await page.evaluate(async () => {
  const t0 = performance.now();
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/ort/ort.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const ort = window.ort;
  ort.env.wasm.wasmPaths = '/vendor/ort/';
  ort.env.wasm.numThreads = 1;
  const loadMs = Math.round(performance.now() - t0);
  const t1 = performance.now();
  const session = await ort.InferenceSession.create('/vendor/models/u2netp.onnx', { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const createMs = Math.round(performance.now() - t1);

  // synthetic test image: a bright disc on a busy gradient (known ground truth)
  const S = 320;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#20304a'); grad.addColorStop(1, '#7a6a3a');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  g.fillStyle = '#e8503a'; g.beginPath(); g.arc(160, 160, 80, 0, Math.PI * 2); g.fill();
  const truth = new Uint8Array(S * S);
  for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) truth[y * S + x] = Math.hypot(x - 160, y - 160) <= 80 ? 1 : 0;

  const img = g.getImageData(0, 0, S, S).data;
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * S * S + i] = (img[i * 4 + c] / 255 - mean[c]) / std[c];
  }
  const t2 = performance.now();
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S]) };
  const res = await session.run(feeds);
  const inferMs = Math.round(performance.now() - t2);
  const mask = res[session.outputNames[0]].data;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  const values = [];
  for (let i = 0; i < S * S; i += 1) {
    const v = mask[i];
    if (i % 997 === 0) values.push(Number(v.toFixed(2)));
    const on = v > 0.5;
    if (on && truth[i]) tp += 1; else if (on && !truth[i]) fp += 1; else if (!on && truth[i]) fn += 1; else tn += 1;
  }
  const iou = tp / (tp + fp + fn);
  return { loadMs, createMs, inferMs, iou: Number(iou.toFixed(3)), tp, fp, fn, tn, sample: values.slice(0, 8), outName: session.outputNames[0] };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
