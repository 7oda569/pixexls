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

// The two models read different scripts, and neither reads the other's. Arabic first (it is the
// common case here), then English when the result looks like it was read with the wrong model: low
// confidence, no Arabic letters at all, or Latin letters the Arabic model should never have produced.
// The winner is the reading that actually recognised more characters, weighted by its confidence.
export async function recognizeAuto(dataUrl, { onProgress = null } = {}) {
  const score = (r) => {
    const t = String((r && r.text) || '');
    const letters = (t.match(/[\u0621-\u064A]/g) || []).length + (t.match(/[A-Za-z]/g) || []).length + (t.match(/[0-9٠-٩]/g) || []).length;
    const conf = Number((r && r.confidence) || 0) / 100;
    return letters * (0.35 + conf);
  };
  const first = await recognizeImage(dataUrl, { lang: 'ara', onProgress });
  if (!first || !first.ok) return first;
  const text = String(first.text || '');
  const arabic = (text.match(/[\u0621-\u064A]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const conf = Number(first.confidence || 0);
  const worthRetrying = arabic === 0 || latin > 0 || conf < 75;
  if (!worthRetrying) return { ...first, lang: 'ara' };
  const second = await recognizeImage(dataUrl, { lang: 'eng', onProgress });
  if (!second || !second.ok) return { ...first, lang: 'ara' };
  return score(second) > score(first)
    ? { ...second, lang: 'eng', alsoTried: 'ara' }
    : { ...first, lang: 'ara', alsoTried: 'eng' };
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
  const total = rows * cols;
  let done = 0;
  const tiles = [];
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
      if (!res || !res.ok) continue;
      const words = [];
      for (const w of res.words || []) {
        const b = w.bbox || {};
        if (!b || !Number(b.x1)) continue;
        // A word that runs into the crop edge is a fragment of a bigger one: the tile only saw part of
        // it. Reading the left half of "عرض خاص" gave "ناص" at 95% confidence — a confident guess at
        // half a word. Edge words are kept only if another tile also read the same word whole.
        const touchesLeft = Number(b.x0) <= 2 && sx > 0;
        const touchesRight = Number(b.x1) >= sw - 2 && sx + sw < W;
        const touchesTop = Number(b.y0) <= 2 && sy > 0;
        const touchesBottom = Number(b.y1) >= sh - 2 && sy + sh < H;
        words.push({
          text: String(w.text || '').trim(),
          confidence: Math.round(Number(w.confidence) || 0),
          edge: touchesLeft || touchesRight || touchesTop || touchesBottom,
          bbox: { x0: sx + Number(b.x0 || 0), y0: sy + Number(b.y0 || 0), x1: sx + Number(b.x1 || 0), y1: sy + Number(b.y1 || 0) }
        });
      }
      tiles.push({ row: r, col: c, text: (res.text || '').trim(), confidence: res.confidence, words });
    }
  }
  const allWords = tiles.flatMap((t) => t.words);
  if (!allWords.length) return { ok: false, reason: 'noResult', ms: Math.round(performance.now() - started) };

  // Keep a word if it was read without touching a crop edge, or if another tile read the same word
  // away from its edge (that is the confirmation a fragment cannot have).
  const cleanText = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const confirmed = new Set(allWords.filter((w) => !w.edge).map((w) => cleanText(w.text)));
  let kept = allWords.filter((w) => !w.edge || confirmed.has(cleanText(w.text)));

  // An edge word that nothing confirmed gets one more chance: crop a padded window around it and read
  // that. A fragment ("ناص" from half of "عرض خاص") does not survive the re-read; a whole word that
  // merely happened to sit on a crop line does ("خاص"). This costs one OCR pass per suspect word, and
  // only when there are suspects.
  const suspects = allWords.filter((w) => w.edge && !confirmed.has(cleanText(w.text)));
  if (suspects.length) {
    const pad = Math.round(Math.min(W, H) * 0.06);
    for (const w of suspects) {
      const x0 = Math.max(0, w.bbox.x0 - pad);
      const y0 = Math.max(0, w.bbox.y0 - pad);
      const x1 = Math.min(W, w.bbox.x1 + pad);
      const y1 = Math.min(H, w.bbox.y1 + pad);
      const cv = document.createElement('canvas');
      cv.width = Math.max(8, x1 - x0);
      cv.height = Math.max(8, y1 - y0);
      cv.getContext('2d').drawImage(img, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
      const again = await recognizeImage(cv.toDataURL('image/png'), { lang });
      const seen = cleanText(again && again.text);
      if (seen && seen.includes(cleanText(w.text))) kept = kept.concat([{ ...w, edge: false }]);
      onProgress?.({ tile: done, tiles: total, status: 'verify' });
    }
  }

  // The same word can be seen by two overlapping tiles: keep one, with the higher confidence.
  const unique = [];
  for (const w of kept) {
    const dup = unique.find((u) => cleanText(u.text) === cleanText(w.text)
      && Math.abs(u.bbox.y0 - w.bbox.y0) < 24
      && Math.abs((u.bbox.x0 + u.bbox.x1) / 2 - (w.bbox.x0 + w.bbox.x1) / 2) < 40);
    if (dup) { if (w.confidence > dup.confidence) Object.assign(dup, w); continue; }
    unique.push({ ...w });
  }

  // Words back into lines: group by vertical overlap, then order right to left inside the line.
  const lines = [];
  for (const w of unique.slice().sort((a, b) => (a.bbox.y0 - b.bbox.y0) || (b.bbox.x0 - a.bbox.x0))) {
    const h = w.bbox.y1 - w.bbox.y0;
    const line = lines.find((l) => {
      const overlapY = Math.min(l.y1, w.bbox.y1) - Math.max(l.y0, w.bbox.y0);
      return overlapY > 0.5 * Math.min(l.y1 - l.y0, h);
    });
    if (line) {
      line.words.push(w);
      line.x0 = Math.min(line.x0, w.bbox.x0); line.x1 = Math.max(line.x1, w.bbox.x1);
      line.y0 = Math.min(line.y0, w.bbox.y0); line.y1 = Math.max(line.y1, w.bbox.y1);
      line.confidence = Math.max(line.confidence, w.confidence);
    } else {
      lines.push({ words: [w], x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, confidence: w.confidence });
    }
  }
  const outLines = lines
    .sort((a, b) => a.y0 - b.y0)
    .map((l, i) => ({
      text: l.words.slice().sort((a, b) => b.bbox.x0 - a.bbox.x0).map((w) => w.text).join(' '),
      confidence: l.confidence,
      x: Math.round(l.x0), y: Math.round(l.y0), w: Math.round(l.x1 - l.x0), h: Math.round(l.y1 - l.y0),
      line: i
    }))
    .filter((l) => l.text.trim());
  return {
    ok: true,
    text: outLines.map((l) => l.text).join('\n'),
    lines: outLines,
    tiles: tiles.length,
    words: unique.map((w) => ({ text: w.text, confidence: w.confidence, bbox: w.bbox })),
    droppedEdges: allWords.length - kept.length,
    width: W,
    height: H,
    confidence: outLines.length ? Math.max(...outLines.map((l) => l.confidence)) : 0,
    ms: Math.round(performance.now() - started),
    lang
  };
}
