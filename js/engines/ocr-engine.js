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

// Tesseract reads text best when a character is roughly 30-40px tall. A 120px headline on a poster is
// far outside that range, so the same image is read at a few scales and the lines are merged by
// confidence. No model, no download: the same vendored engine, used at sizes it can actually read.
export async function recognizeImageMultiScale(dataUrl, { lang = 'ara', scales = [1, 0.5, 0.25], onProgress = null } = {}) {
  if (!ocrSupported()) return { ok: false, reason: 'unsupported' };
  if (!dataUrl) return { ok: false, reason: 'noImage' };
  const started = performance.now();
  const runs = [];
  for (const scale of scales) {
    let url = dataUrl;
    if (scale !== 1) {
      try { url = await rescaleDataUrl(dataUrl, scale); } catch { continue; }
    }
    const r = await recognizeImage(url, { lang, onProgress: scale === 1 ? onProgress : null });
    if (r && r.ok) runs.push({ scale, text: r.text, confidence: r.confidence, words: r.words, ms: r.ms });
  }
  if (!runs.length) return { ok: false, reason: 'noResult', ms: Math.round(performance.now() - started) };
  // Line by line, the reading with the highest confidence wins; identical lines are kept once.
  const lines = [];
  const seen = new Set();
  const ordered = runs.slice().sort((a, b) => b.confidence - a.confidence);
  for (const run of ordered) {
    for (const line of String(run.text || '').split('\n')) {
      const clean = line.trim();
      if (!clean) continue;
      const key = clean.replace(/\s+/g, ' ');
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push({ text: clean, scale: run.scale, confidence: run.confidence });
    }
  }
  return {
    ok: true,
    text: lines.map((l) => l.text).join('\n'),
    lines,
    runs: runs.map((r) => ({ scale: r.scale, confidence: r.confidence, ms: r.ms, chars: (r.text || '').length })),
    confidence: Math.max(...runs.map((r) => r.confidence)),
    bestScale: ordered[0].scale,
    ms: Math.round(performance.now() - started),
    lang
  };
}

// One image, another size. A canvas keeps the aspect ratio and the pixels; nothing is downloaded.
async function rescaleDataUrl(dataUrl, scale) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const cv = document.createElement('canvas');
  cv.width = Math.max(8, Math.round(img.naturalWidth * scale));
  cv.height = Math.max(8, Math.round(img.naturalHeight * scale));
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/png');
}

// Reading a whole poster in one pass loses small text: Tesseract's layout pass treats a thin line as
// noise next to a 120px headline. Cutting the image into overlapping tiles puts every region at a
// size the reader can handle, and the pieces are stitched back in reading order. Same engine, same
// files, zero download.
export async function recognizeImageTiled(dataUrl, { lang = 'ara', rows = 2, cols = 2, overlap = 0.12, onProgress = null } = {}) {
  if (!ocrSupported()) return { ok: false, reason: 'unsupported' };
  if (!dataUrl) return { ok: false, reason: 'noImage' };
  const started = performance.now();
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const tileW = Math.ceil(W / cols);
  const tileH = Math.ceil(H / rows);
  const padX = Math.round(tileW * overlap);
  const padY = Math.round(tileH * overlap);
  const pieces = [];
  const words = [];
  const total = rows * cols;
  let done = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = Math.max(0, c * tileW - padX);
      const sy = Math.max(0, r * tileH - padY);
      const sw = Math.min(W - sx, tileW + padX * 2);
      const sh = Math.min(H - sy, tileH + padY * 2);
      const cv = document.createElement('canvas');
      cv.width = sw; cv.height = sh;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const res = await recognizeImage(cv.toDataURL('image/png'), { lang });
      done += 1;
      // The panel shows this while it works: a cold first read takes over a second, and silence for a
      // second reads as a dead button.
      onProgress?.({ tile: done, tiles: total, status: 'tile' });
      if (res && res.ok && (res.text || '').trim()) pieces.push({ row: r, col: c, text: res.text.trim(), confidence: res.confidence });
      // Words keep their box in the whole image, so the measurement layer can use real line boxes.
      for (const w of (res && res.words) || []) {
        const b = w.bbox || {};
        if (!b || !Number(b.x1)) continue;
        words.push({ text: w.text, confidence: w.confidence, bbox: { x0: sx + Number(b.x0 || 0), y0: sy + Number(b.y0 || 0), x1: sx + Number(b.x1 || 0), y1: sy + Number(b.y1 || 0) } });
      }
    }
  }
  if (!pieces.length) return { ok: false, reason: 'noResult', ms: Math.round(performance.now() - started) };
  // Reading order, and a line seen twice (because tiles overlap) is kept once.
  pieces.sort((a, b) => (a.row - b.row) || (a.col - b.col));
  const seen = new Set();
  const lines = [];
  for (const piece of pieces) {
    for (const line of piece.text.split('\n')) {
      const clean = line.trim();
      if (!clean) continue;
      const key = clean.replace(/\s+/g, ' ');
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push({ text: clean, row: piece.row, col: piece.col, confidence: piece.confidence });
    }
  }
  return {
    ok: true,
    text: lines.map((l) => l.text).join('\n'),
    lines,
    tiles: pieces.length,
    words,
    width: W,
    height: H,
    confidence: Math.max(...pieces.map((p) => p.confidence)),
    ms: Math.round(performance.now() - started),
    lang
  };
}
