// Model-based background removal, entirely on the device: u2netp runs in onnxruntime-web over a
// 320x320 copy of the layer, and the mask comes back scaled to the layer and baked into its mask.
// No key, no server, and the image never leaves the browser.
const ORT_DIR = new URL('../../vendor/ort/', import.meta.url).href;
const MODEL_URL = new URL('../../vendor/models/u2netp.onnx', import.meta.url).href;
const SIZE = 320;

let ortPromise = null;
let sessionPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => res();
    el.onerror = () => rej(new Error('ort script'));
    document.head.appendChild(el);
  });
}

async function ensureOrt() {
  if (ortPromise) return ortPromise;
  ortPromise = (async () => {
    await loadScript(`${ORT_DIR}ort.min.js`);
    const ort = window.ort;
    if (!ort) throw new Error('ort missing');
    ort.env.wasm.wasmPaths = ORT_DIR;
    // One thread on purpose: phones throttle or refuse multithreaded wasm without cross-origin
    // isolation, and the measured difference on a 320x320 pass is small.
    ort.env.wasm.numThreads = 1;
    return ort;
  })();
  return ortPromise;
}

export function bgModelSupported() {
  return typeof WebAssembly === 'object' && typeof fetch === 'function';
}

// The session is expensive (wasm compile + weights) so it is created once and reused.
export function ensureSession() {
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    const ort = await ensureOrt();
    const session = await ort.InferenceSession.create(MODEL_URL, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all'
    });
    return { ort, session };
  })();
  return sessionPromise;
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// Returns { mask: Float32Array (w*h, 0..1), ms } for a canvas/image source.
export async function removeBackgroundModel(source, { onProgress = null } = {}) {
  if (!bgModelSupported()) return { ok: false, reason: 'unsupported' };
  const started = performance.now();
  onProgress?.({ status: 'loading' });
  const { ort, session } = await ensureSession();
  onProgress?.({ status: 'preparing' });

  const sw = source.width || source.naturalWidth;
  const sh = source.height || source.naturalHeight;
  if (!sw || !sh) return { ok: false, reason: 'noImage' };

  // The model wants a square 320x320; the layer is letterboxed into it so nothing is squashed.
  const small = document.createElement('canvas');
  small.width = SIZE; small.height = SIZE;
  const sg = small.getContext('2d');
  sg.fillStyle = '#000';
  sg.fillRect(0, 0, SIZE, SIZE);
  const scale = Math.min(SIZE / sw, SIZE / sh);
  const dw = Math.round(sw * scale), dh = Math.round(sh * scale);
  const dx = Math.round((SIZE - dw) / 2), dy = Math.round((SIZE - dh) / 2);
  sg.drawImage(source, dx, dy, dw, dh);
  const data = sg.getImageData(0, 0, SIZE, SIZE).data;

  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * SIZE * SIZE + i] = (data[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  }

  onProgress?.({ status: 'running' });
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) };
  const out = await session.run(feeds);
  const raw = out[session.outputNames[0]].data;

  // Map the 320x320 answer back to the layer box: crop the letterbox away, then scale.
  const mask = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y += 1) {
    const sy = Math.min(SIZE - 1, Math.round(dy + (y + 0.5) * (dh / sh)));
    for (let x = 0; x < sw; x += 1) {
      const sx = Math.min(SIZE - 1, Math.round(dx + (x + 0.5) * (dw / sw)));
      const v = raw[sy * SIZE + sx];
      mask[y * sw + x] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
  }
  // Soft ramp at the boundary: a raw 0/1 edge looks cut out with scissors on a phone screen.
  // Values between 0.35 and 0.65 get a smoothstep, which keeps the shape but kills the jaggies.
  for (let i = 0; i < mask.length; i += 1) {
    const v = mask[i];
    if (v > 0.35 && v < 0.65) {
      const t = (v - 0.35) / 0.3;
      mask[i] = t * t * (3 - 2 * t);
    }
  }
  return { ok: true, mask, width: sw, height: sh, ms: Math.round(performance.now() - started) };
}

export function resetBgModel() {
  sessionPromise = null;
}
