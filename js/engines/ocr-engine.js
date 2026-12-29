// OCR — Tesseract.js, every byte local: the worker, the wasm core and the Arabic
// traineddata all live in vendor/tesseract/ and are cached by the service worker.
// No key, no server, no CDN call at run time. The worker is created once and reused.
const VENDOR = new URL('../../vendor/tesseract/', import.meta.url).href;

let worker = null;
let workerLang = '';
let queue = Promise.resolve();

export function ocrSupported() {
  return typeof Worker !== 'undefined' && typeof WebAssembly === 'object';
}

async function loadTesseract() {
  const mod = await import(`${VENDOR}tesseract.min.js`);
  return mod.default || window.Tesseract;
}

function makeWorker(lang, onProgress) {
  return loadTesseract().then((T) => T.createWorker(lang, 1, {
    workerPath: `${VENDOR}worker.min.js`,
    corePath: VENDOR,
    langPath: VENDOR,
    logger: (m) => {
      if (!onProgress) return;
      if (m.status) onProgress({ status: m.status, progress: typeof m.progress === 'number' ? m.progress : null });
    }
  }));
}

// Runs are serialised: Tesseract keeps one page in flight, so two clicks must not interleave.
export function recognizeImage(dataUrl, { lang = 'ara', onProgress = null } = {}) {
  const run = async () => {
    if (!ocrSupported()) return { ok: false, reason: 'unsupported' };
    if (!dataUrl) return { ok: false, reason: 'noImage' };
    const started = performance.now();
    if (!worker || workerLang !== lang) {
      if (worker) { try { await worker.terminate(); } catch (err) { /* it is being replaced anyway */ } }
      worker = await makeWorker(lang, onProgress);
      workerLang = lang;
    }
    const res = await worker.recognize(dataUrl);
    const data = (res && res.data) || {};
    const text = String(data.text || '').replace(/\r/g, '').trim();
    const words = (data.words || []).map((w) => ({
      text: String(w.text || '').trim(),
      confidence: Math.round(Number(w.confidence) || 0),
      bbox: w.bbox || null
    })).filter((w) => w.text);
    return {
      ok: true,
      text,
      confidence: Math.round(Number(data.confidence) || 0),
      words,
      ms: Math.round(performance.now() - started),
      lang
    };
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

export async function terminateOcr() {
  if (worker) { try { await worker.terminate(); } catch (err) { /* already gone */ } }
  worker = null;
  workerLang = '';
}

export function ocrVendorPath() { return VENDOR; }
