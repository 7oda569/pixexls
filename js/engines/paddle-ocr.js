// Reading the text in a design — PaddleOCR PP-OCRv5 (Arabic recogniser + mobile detector), ONNX via
// onnxruntime-web, running in the page. No key, no server, nothing leaves the device.
//
// This is a second reader next to the Tesseract one (ocr-engine.js): Tesseract is smaller and already
// shipped, this one reads large display type and Arabic-Indic digits that Tesseract misses.
//
// Two details are exact because they were measured against a working build:
//   · box points must be ordered TL,TR,BR,BL (by sum/diff) before the crop — otherwise every crop is
//     mirrored and the text comes out reversed;
//   · the recogniser returns text in visual order, so each line is reversed before it is shown.
// The runtime and both models are self-hosted (the CSP forbids a CDN) and cached after first use.

const VENDOR = 'js/vendor/ocr/';
const ORT_DIR = 'js/vendor/ort/';
const CACHE_NAME = 'pixexls-paddle-ocr-v1';
const DET_URL = `${VENDOR}det.onnx`;
const REC_URL = `${VENDOR}rec.onnx`;
const CHARSET_URL = `${VENDOR}charset.json`;

// Measured on disk: det 4.8 MB + rec 8.0 MB + the wasm runtime 11.2 MB.
export const PADDLE_BYTES = { det: 4826518, rec: 7998947, runtime: 11246032, total: 4826518 + 7998947 + 11246032 };

let ortPromise = null;
let enginePromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.dataset.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('script ' + src));
    document.head.appendChild(s);
  });
}

async function cachedBytes(url, onProgress) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) {
      const buf = await hit.arrayBuffer();
      if (buf.byteLength > 1024) { onProgress?.(1, buf.byteLength, buf.byteLength, true); return buf; }
    }
  } catch { /* no cache storage: fetch it */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !res.body.getReader) {
    const buf = await res.arrayBuffer();
    onProgress?.(1, buf.byteLength, buf.byteLength, false);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress?.(total ? Math.min(0.99, got / total) : null, got, total, false);
  }
  const blob = new Blob(chunks);
  try { const cache = await caches.open(CACHE_NAME); await cache.put(url, new Response(blob)); } catch { /* optimisation only */ }
  onProgress?.(1, got, total || got, false);
  return blob.arrayBuffer();
}

export function paddleSupported() {
  return typeof window !== 'undefined' && typeof WebAssembly === 'object' && typeof document !== 'undefined';
}

export function loadPaddle(onStatus) {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    onStatus?.({ stage: 'runtime' });
    if (!ortPromise) {
      ortPromise = loadScript(`${ORT_DIR}ort.min.js`).then(() => {
        const ort = window.ort;
        if (!ort) throw new Error('ort missing');
        ort.env.wasm.wasmPaths = new URL(ORT_DIR, document.baseURI).href;
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;
        ort.env.logLevel = 'error';
        return ort;
      });
    }
    const ort = await ortPromise;
    const progress = (label) => (pct, got, total, fromCache) => onStatus?.({ stage: 'download', label, pct, got, total, fromCache });
    const [detBytes, recBytes, charset] = await Promise.all([
      cachedBytes(DET_URL, progress('det')),
      cachedBytes(REC_URL, progress('rec')),
      fetch(CHARSET_URL).then((r) => r.json())
    ]);
    onStatus?.({ stage: 'session' });
    const [det, rec] = await Promise.all([
      ort.InferenceSession.create(new Uint8Array(detBytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }),
      ort.InferenceSession.create(new Uint8Array(recBytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
    ]);
    const vocab = [...charset, ' '];
    onStatus?.({ stage: 'ready' });
    return { ort, det, rec, vocab };
  })().catch((err) => { enginePromise = null; throw err; });
  return enginePromise;
}

function toCanvas(src, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h);
  return cv;
}

function detInput(canvas) {
  const scale = Math.min(1, 1280 / Math.max(canvas.width, canvas.height));
  const rw = Math.max(32, Math.round((canvas.width * scale) / 32) * 32);
  const rh = Math.max(32, Math.round((canvas.height * scale) / 32) * 32);
  const small = toCanvas(canvas, rw, rh);
  const data = small.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, rw, rh).data;
  const out = new Float32Array(3 * rw * rh);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    for (let c = 0; c < 3; c += 1) out[c * rw * rh + p] = ((data[i + c] / 255) - mean[c]) / std[c];
  }
  return { tensor: out, w: rw, h: rh, sx: canvas.width / rw, sy: canvas.height / rh };
}

function boxesFromProb(prob, w, h, sx, sy) {
  const thr = 0.3;
  const seen = new Uint8Array(w * h);
  const boxes = [];
  const stack = [];
  for (let start = 0; start < prob.length; start += 1) {
    if (seen[start] || prob[start] < thr) continue;
    let minX = w, maxX = -1, minY = h, maxY = -1, sum = 0, count = 0;
    stack.length = 0; stack.push(start); seen[start] = 1;
    while (stack.length) {
      const idx = stack.pop();
      const x = idx % w, y = (idx / w) | 0;
      sum += prob[idx]; count += 1;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (!seen[n] && prob[n] >= thr) { seen[n] = 1; stack.push(n); }
      }
    }
    if (count < 12) continue;
    const score = sum / count;
    if (score < 0.6) continue;
    boxes.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, score });
  }
  return boxes.map((b) => {
    const pad = Math.max(2, Math.round(Math.min(b.w, b.h) * 0.9));
    return {
      x: Math.max(0, (b.x - pad) * sx),
      y: Math.max(0, (b.y - pad) * sy),
      w: (b.w + pad * 2) * sx,
      h: (b.h + pad * 2) * sy,
      score: b.score
    };
  });
}

function mergeLines(boxes) {
  const sorted = [...boxes].sort((a, b) => a.y - b.y || b.x - a.x);
  const lines = [];
  for (const b of sorted) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.y + l.h, b.y + b.h) - Math.max(l.y, b.y);
      return overlap > Math.min(l.h, b.h) * 0.5;
    });
    if (!line) { lines.push({ ...b }); continue; }
    const x1 = Math.min(line.x, b.x);
    const x2 = Math.max(line.x + line.w, b.x + b.w);
    const y1 = Math.min(line.y, b.y);
    const y2 = Math.max(line.y + line.h, b.y + b.h);
    line.x = x1; line.y = y1; line.w = x2 - x1; line.h = y2 - y1;
    line.score = Math.max(line.score, b.score);
  }
  return lines.sort((a, b) => a.y - b.y);
}

function recInput(canvas, box) {
  const h = 48;
  const w = Math.max(16, Math.min(320, Math.round((h * box.w) / Math.max(1, box.h))));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(3 * w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    for (let c = 0; c < 3; c += 1) out[c * w * h + p] = (data[i + c] / 255 - 0.5) / 0.5;
  }
  return { tensor: out, w, h };
}

function decodeCtc(logits, dims, vocab) {
  const T = dims[dims.length - 2];
  const C = dims[dims.length - 1];
  let text = '';
  let last = -1;
  let confSum = 0;
  let confN = 0;
  for (let t = 0; t < T; t += 1) {
    let best = 0;
    let bestP = -Infinity;
    for (let c = 0; c < C; c += 1) {
      const v = logits[t * C + c];
      if (v > bestP) { bestP = v; best = c; }
    }
    if (best !== 0 && best !== last) {
      text += vocab[best - 1] || '';
      confSum += Math.exp(bestP);
      confN += 1;
    }
    last = best;
  }
  return { text, confidence: confN ? confSum / confN : 0 };
}

export async function readDesign(canvas, { onStatus, onProgress } = {}) {
  const { ort, det, rec, vocab } = await loadPaddle(onStatus);
  onStatus?.({ stage: 'detect' });
  const { tensor, w, h, sx, sy } = detInput(canvas);
  const detOut = await det.run({ [det.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, h, w]) });
  const probTensor = detOut[det.outputNames[0]];
  const dims = probTensor.dims;
  const pw = dims[dims.length - 1];
  const ph = dims[dims.length - 2];
  const boxes = mergeLines(boxesFromProb(probTensor.data, pw, ph, sx, sy));
  const lines = [];
  for (let i = 0; i < boxes.length; i += 1) {
    onStatus?.({ stage: 'recognise', done: i, total: boxes.length });
    onProgress?.(i + 1, boxes.length);
    const box = boxes[i];
    const { tensor: rt, w: rw, h: rh } = recInput(canvas, box);
    const out = await rec.run({ [rec.inputNames[0]]: new ort.Tensor('float32', rt, [1, 3, rh, rw]) });
    const t = out[rec.outputNames[0]];
    const decoded = decodeCtc(t.data, t.dims, vocab);
    const text = decoded.text.split('').reverse().join('').trim();
    if (text) lines.push({ text, confidence: Math.round(decoded.confidence * 100) / 100, box: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) }, size: Math.round(box.h) });
  }
  return { ok: true, lines, count: lines.length };
}
