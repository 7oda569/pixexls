// Swin2SR (خفيف، ×٢) — تكبير الدقة على الجهاز (فتحة upscale في js/engines/ai-models.js).
//
// الموديل: Xenova/swin2SR-lightweight-x2-64 (ONNX مُكمَّم، 7.1MB) — يعمل داخل onnxruntime-web
// من vendor/ort، من غير سيرفر ومن غير مفتاح. أصل الموديل mv-lab/swin2sr (Apache-2.0).
//
// المعامل: options.scale = 2 (الأصلي) أو 4 (مرورين على نفس الموديل، الوقت ×٤ تقريبًا).
// المدخل بيتحاذى لأسفل ليكون من مضاعفات 64 (شرط نافذة الموديل)، والقناع الزيادة بيتقص من المخرج.
import { registerModel } from './ai-models.js';

const ORT_DIR = new URL('../../vendor/ort/', import.meta.url).href;
const MODEL_URL = new URL('../../vendor/models/swin2sr-x2-lightweight-quantized.onnx', import.meta.url).href;
const SIZE_BYTES = 7_082_844;
const WINDOW = 64;
const MAX_INPUT = 1024; // فوق كده الوقت والذاكرة بيخرجوا عن حدود الموبايل

let ortPromise = null;
let sessionPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => res();
    el.onerror = () => rej(new Error('مش قادر أحمّل onnxruntime-web من vendor/ort/'));
    document.head.appendChild(el);
  });
}

async function ensureOrt() {
  if (ortPromise) return ortPromise;
  ortPromise = (async () => {
    if (!window.ort) await loadScript(`${ORT_DIR}ort.min.js`);
    const ort = window.ort;
    if (!ort) throw new Error('onnxruntime-web مش موجود — الملف vendor/ort/ort.min.js ناقص');
    ort.env.wasm.wasmPaths = ORT_DIR;
    ort.env.wasm.numThreads = 1;
    return ort;
  })();
  return ortPromise;
}

async function fetchModel(onProgress) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error('ملف الموديل مش موجود في vendor/models/swin2sr-x2-lightweight-quantized.onnx — نزّله الأول (شوف INTEGRATION.md)');
  const total = Number(res.headers.get('content-length')) || SIZE_BYTES;
  if (!res.body || !onProgress) {
    onProgress?.({ status: 'download', loaded: total, total });
    return new Uint8Array(await res.arrayBuffer());
  }
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress({ status: 'download', loaded, total });
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function ensureSession(onProgress) {
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    const ort = await ensureOrt();
    onProgress?.({ status: 'loading' });
    const bytes = await fetchModel(onProgress);
    onProgress?.({ status: 'compile' });
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all'
    });
    return { ort, session };
  })();
  sessionPromise.catch(() => { sessionPromise = null; });
  return sessionPromise;
}

// مرور واحد ×٢: يدخل canvas، يخرج canvas بمقاس الضعف.
async function pass2x(ort, session, source, sw, sh) {
  const padW = Math.ceil(sw / WINDOW) * WINDOW;
  const padH = Math.ceil(sh / WINDOW) * WINDOW;

  const canvas = document.createElement('canvas');
  canvas.width = padW;
  canvas.height = padH;
  const g = canvas.getContext('2d');
  g.drawImage(source, 0, 0, sw, sh);
  // الحواف الزيادة بتتمدّد من آخر بكسل (replicate) بدل أسود، عشان ما تطلعش خطوط في الأطراف.
  if (padW > sw) g.drawImage(canvas, sw - 1, 0, 1, sh, sw, 0, padW - sw, sh);
  if (padH > sh) g.drawImage(canvas, 0, sh - 1, padW, 1, 0, sh, padW, padH - sh);
  const px = g.getImageData(0, 0, padW, padH).data;

  const plane = padW * padH;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i += 1) {
    input[i] = px[i * 4] / 255;
    input[plane + i] = px[i * 4 + 1] / 255;
    input[2 * plane + i] = px[i * 4 + 2] / 255;
  }

  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, padH, padW]) };
  const result = await session.run(feeds);
  const raw = result[session.outputNames[0]].data;
  const outW = padW * 2;
  const outH = padH * 2;

  const big = document.createElement('canvas');
  big.width = outW;
  big.height = outH;
  const bg = big.getContext('2d');
  const img = bg.createImageData(outW, outH);
  const oplane = outW * outH;
  for (let i = 0; i < oplane; i += 1) {
    img.data[i * 4] = Math.max(0, Math.min(255, Math.round(raw[i] * 255)));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(raw[oplane + i] * 255)));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(raw[2 * oplane + i] * 255)));
    img.data[i * 4 + 3] = 255;
  }
  bg.putImageData(img, 0, 0);

  // قص الحشو الزيادة.
  const out = document.createElement('canvas');
  out.width = sw * 2;
  out.height = sh * 2;
  out.getContext('2d').drawImage(big, 0, 0, sw * 2, sh * 2, 0, 0, sw * 2, sh * 2);
  return out;
}

async function run({ image, width, height }, options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
  const sw = Math.round(Number(width) || image?.width || image?.naturalWidth || 0);
  const sh = Math.round(Number(height) || image?.height || image?.naturalHeight || 0);
  if (!sw || !sh) throw new Error('مفيش صورة أدخلها للموديل — اختار طبقة فيها صورة الأول.');
  if (Math.max(sw, sh) > MAX_INPUT) {
    throw new Error(`الصورة كبيرة على التكبير (${sw}×${sh}) — أكبر مقاس ${MAX_INPUT} بكسل، صغّرها الأول.`);
  }

  const scale = Number(options.scale) === 4 ? 4 : 2;
  const { ort, session } = await ensureSession(onProgress);

  onProgress?.({ status: 'running', pass: 1, passes: scale === 4 ? 2 : 1 });
  let out = await pass2x(ort, session, image, sw, sh);
  if (scale === 4) {
    onProgress?.({ status: 'running', pass: 2, passes: 2 });
    out = await pass2x(ort, session, out, out.width, out.height);
  }
  return { image: out, kind: 'image' };
}

registerModel('upscale', {
  id: 'swin2sr-lightweight-x2',
  name: 'Swin2SR خفيف ×٢',
  license: 'Apache-2.0',
  sizeBytes: SIZE_BYTES,
  run
});

export const upscaleInfo = { id: 'swin2sr-lightweight-x2', sizeBytes: SIZE_BYTES, maxInput: MAX_INPUT };
