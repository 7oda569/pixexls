// Depth-Anything v2 (small) — خريطة العمق على الجهاز (فتحة depth في js/engines/ai-models.js).
//
// الموديل: onnx-community/depth-anything-v2-small (ONNX مُكمَّم، 27.3MB) — يعمل داخل
// onnxruntime-web من vendor/ort، من غير سيرفر ومن غير مفتاح. الترخيص Apache-2.0.
//
// المخرج قناع رمادي بمقاس الصورة الأصلي: فاتح = قريب من الكاميرا، غامق = بعيد.
import { registerModel } from './ai-models.js';

const ORT_DIR = new URL('../../vendor/ort/', import.meta.url).href;
const MODEL_URL = new URL('../../vendor/models/depth-anything-v2-small-quantized.onnx', import.meta.url).href;
const SIZE = 518;
const SIZE_BYTES = 27_258_801;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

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
  if (!res.ok) throw new Error('ملف الموديل مش موجود في vendor/models/depth-anything-v2-small-quantized.onnx — نزّله الأول (شوف INTEGRATION.md)');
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

  const src = document.createElement('canvas');
  src.width = SIZE;
  src.height = SIZE;
  const sg = src.getContext('2d');
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(image, 0, 0, SIZE, SIZE);
  const px = sg.getImageData(0, 0, SIZE, SIZE).data;

  const plane = SIZE * SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      input[c * plane + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    }
  }

  onProgress?.({ status: 'running' });
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) };
  const result = await session.run(feeds);
  const raw = result[session.outputNames[0]].data;

  // تطبيع للعمق على 0..255: الموديل بيرجّع مسافة (أصغر = أقرب عند بعض النسخ)، فبنعكس لو لزم
  // بحيث النتيجة تبقى «فاتح = قريب» زي عقد الفتحة.
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < plane; i += 1) {
    if (raw[i] < min) min = raw[i];
    if (raw[i] > max) max = raw[i];
  }
  const span = max - min || 1;

  const gray = document.createElement('canvas');
  gray.width = SIZE;
  gray.height = SIZE;
  const gg = gray.getContext('2d');
  const img = gg.createImageData(SIZE, SIZE);
  for (let i = 0; i < plane; i += 1) {
    const v = Math.round(((raw[i] - min) / span) * 255);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  gg.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const og = out.getContext('2d');
  og.imageSmoothingQuality = 'high';
  og.drawImage(gray, 0, 0, sw, sh);

  return { image: out, kind: 'mask' };
}

registerModel('depth', {
  id: 'depth-anything-v2-small',
  name: 'Depth-Anything v2 (small)',
  license: 'Apache-2.0',
  sizeBytes: SIZE_BYTES,
  run
});

export const depthInfo = { id: 'depth-anything-v2-small', sizeBytes: SIZE_BYTES, input: SIZE };
