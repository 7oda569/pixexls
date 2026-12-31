// MODNet — قص الخلفية على الجهاز (فتحة matte)، البديل المُرخَّص Apache-2.0 لموديل RMBG.
//
// الموديل: Xenova/modnet (ONNX مُكمَّم، 6.6MB) — أصغر ٦.٧ مرة من RMBG وأسرع، وترخيصه تجاري مسموح.
// يعمل داخل onnxruntime-web من vendor/ort. الصورة ما بتطلعش من المتصفح، ومفيش مفتاح.
//
// التسجيل عند الاستيراد من غير تنزيل؛ التنزيل أول تشغيل بس.
import { registerModel } from './ai-models.js';

const ORT_DIR = new URL('../../vendor/ort/', import.meta.url).href;
const MODEL_URL = new URL('../../vendor/models/modnet-quantized.onnx', import.meta.url).href;
const SIZE = 512;
const SIZE_BYTES = 6_632_188;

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
  if (!res.ok) throw new Error('ملف الموديل مش موجود في vendor/models/modnet-quantized.onnx — نزّله الأول (شوف INTEGRATION.md)');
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

async function run({ image, width, height }, options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
  const sw = Math.round(Number(width) || image?.width || image?.naturalWidth || 0);
  const sh = Math.round(Number(height) || image?.height || image?.naturalHeight || 0);
  if (!sw || !sh) throw new Error('مفيش صورة أدخلها للموديل — اختار طبقة فيها صورة الأول.');

  const { ort, session } = await ensureSession(onProgress);

  // مربع 512×512 بنسبة الأبعاد (letterbox) — القناع بيرجع لمنطقة الصورة الأصلية بالظبط.
  const src = document.createElement('canvas');
  src.width = SIZE;
  src.height = SIZE;
  const sg = src.getContext('2d');
  sg.fillStyle = '#000';
  sg.fillRect(0, 0, SIZE, SIZE);
  const scale = Math.min(SIZE / sw, SIZE / sh);
  const dw = Math.round(sw * scale);
  const dh = Math.round(sh * scale);
  const dx = Math.round((SIZE - dw) / 2);
  const dy = Math.round((SIZE - dh) / 2);
  sg.drawImage(image, dx, dy, dw, dh);
  const px = sg.getImageData(0, 0, SIZE, SIZE).data;

  const plane = SIZE * SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i += 1) {
    input[i] = (px[i * 4] / 255 - 0.5) / 0.5;
    input[plane + i] = (px[i * 4 + 1] / 255 - 0.5) / 0.5;
    input[2 * plane + i] = (px[i * 4 + 2] / 255 - 0.5) / 0.5;
  }

  onProgress?.({ status: 'running' });
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) };
  const result = await session.run(feeds);
  const alpha = result[session.outputNames[0]].data;

  const mask = document.createElement('canvas');
  mask.width = SIZE;
  mask.height = SIZE;
  const mg = mask.getContext('2d');
  const img = mg.createImageData(SIZE, SIZE);
  for (let i = 0; i < plane; i += 1) {
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, alpha[i])) * 255);
  }
  mg.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const og = out.getContext('2d');
  og.imageSmoothingQuality = 'high';
  og.drawImage(mask, dx, dy, dw, dh, 0, 0, sw, sh);

  return { image: out, kind: 'mask' };
}

registerModel('matte', {
  id: 'modnet',
  name: 'MODNet',
  license: 'Apache-2.0',
  sizeBytes: SIZE_BYTES,
  run
});

export const modnetInfo = { id: 'modnet', sizeBytes: SIZE_BYTES, input: SIZE };
