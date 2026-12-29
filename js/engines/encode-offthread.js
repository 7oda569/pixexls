// Bridge to the encode worker: hand it a canvas, get the encoded bytes back.
// Falls back to null when the browser has no OffscreenCanvas in workers, so the caller can
// use the old on-page path instead of failing.
let worker = null;
let seq = 0;
const pending = new Map();

export function offThreadEncodeSupported() {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function';
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('js/engines/encode-worker.js', document.baseURI), { type: 'module' });
  worker.onmessage = (e) => {
    const { id } = e.data || {};
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    if (e.data.ok) job.resolve({ blob: new Blob([e.data.buf], { type: e.data.type }), size: e.data.size, type: e.data.type });
    else job.reject(new Error(e.data.error || 'encode failed'));
  };
  worker.onerror = () => {
    for (const [, job] of pending) job.reject(new Error('encode worker failed'));
    pending.clear();
    try { worker.terminate(); } catch { /* ignore */ }
    worker = null;
  };
  return worker;
}

export async function encodeOffThread(canvas, type, quality) {
  if (!offThreadEncodeSupported()) return null;
  let bitmap;
  try { bitmap = await createImageBitmap(canvas); } catch { return null; }
  const w = ensureWorker();
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    try {
      w.postMessage({ id, bitmap, type, quality }, [bitmap]);
    } catch (err) {
      pending.delete(id);
      reject(err);
    }
  });
}
