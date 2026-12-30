// Animated GIF writer — real GIF89a bytes, written here, no library (req. 80/…).
// The timeline already holds the frames, so a GIF is just: render each frame,
// quantise the colours to a 256-entry palette, LZW-compress the indices and
// assemble the blocks. Honest limit: GIF has 256 colours per frame, so smooth
// gradients band a little — that is the format, not a bug.
import { validateDocument } from './document-engine.js';
import { renderDocument } from './render-engine.js';
import { paintGrain, grainSeed } from './grain-engine.js';
import { coverageOf, judgeFrames } from './frame-coverage.js';
import { yieldToUi } from './export-job.js';

const MAX_COLORS = 256;

// ---------- colour quantisation (median cut over a 5-bit histogram) ----------
function histogram(frames) {
  const bins = new Map();
  for (const data of frames) {
    for (let i = 0; i < data.length; i += 16) { // sample every 4th pixel
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bin = bins.get(key);
      if (bin) { bin.n++; bin.r += r; bin.g += g; bin.b += b; }
      else bins.set(key, { n: 1, r, g, b, key });
    }
  }
  return [...bins.values()];
}

function splitBox(box) {
  const span = (k) => {
    let lo = 255, hi = 0;
    for (const b of box) {
      const v = (b.key >> k) & 31;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return hi - lo;
  };
  const spans = [span(10), span(5), span(0)];
  const axis = spans.indexOf(Math.max(...spans));
  const shift = axis === 0 ? 10 : axis === 1 ? 5 : 0;
  const sorted = box.slice().sort((a, b) => ((a.key >> shift) & 31) - ((b.key >> shift) & 31));
  const total = sorted.reduce((s, b) => s + b.n, 0);
  let acc = 0, cut = 1;
  for (let i = 0; i < sorted.length - 1; i++) {
    acc += sorted[i].n;
    if (acc >= total / 2) { cut = i + 1; break; }
  }
  return [sorted.slice(0, cut), sorted.slice(cut)];
}

function buildPalette(bins) {
  if (!bins.length) return [[0, 0, 0]];
  let boxes = [bins];
  while (boxes.length < MAX_COLORS) {
    let best = -1, bestScore = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      const n = box.reduce((s, b) => s + b.n, 0);
      if (n > bestScore) { bestScore = n; best = i; }
    });
    if (best < 0) break;
    const [a, b] = splitBox(boxes[best]);
    if (!a.length || !b.length) { boxes[best] = boxes[best]; break; }
    boxes.splice(best, 1, a, b);
  }
  return boxes.map((box) => {
    let n = 0, r = 0, g = 0, b = 0;
    for (const bin of box) { n += bin.n; r += bin.r; g += bin.g; b += bin.b; }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}

function nearestCache(palette) {
  const cache = new Int16Array(32768).fill(-1);
  return (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const hit = cache[key];
    if (hit >= 0) return hit;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i];
      const dr = r - p[0], dg = g - p[1], db = b - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) { bestD = d; best = i; }
    }
    cache[key] = best;
    return best;
  };
}

// ---------- LZW ----------
function lzwEncode(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let dictSize = eoiCode + 1;
  let dict = new Map();
  const out = [];
  let cur = 0, shift = 0;
  const write = (code) => {
    cur |= code << shift;
    shift += codeSize;
    while (shift >= 8) { out.push(cur & 255); cur >>= 8; shift -= 8; }
  };
  write(clearCode);
  if (!indices.length) { write(eoiCode); if (shift > 0) out.push(cur & 255); return out; }
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const found = dict.get(key);
    if (found !== undefined) { prefix = found; continue; }
    write(prefix);
    if (dictSize < 4096) {
      dict.set(key, dictSize++);
      if (dictSize > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      write(clearCode);
      dict = new Map();
      dictSize = eoiCode + 1;
      codeSize = minCodeSize + 1;
    }
    prefix = k;
  }
  write(prefix);
  write(eoiCode);
  if (shift > 0) out.push(cur & 255);
  return out;
}

function blocks(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const slice = bytes.slice(i, i + 255);
    out.push(slice.length, ...slice);
  }
  out.push(0);
  return out;
}

const u16 = (v) => [v & 255, (v >> 8) & 255];

// ---------- assembly ----------
export function encodeGif({ width, height, palette, frames, delayCs, loop = true }) {
  const bytes = [];
  for (const ch of 'GIF89a') bytes.push(ch.charCodeAt(0));
  bytes.push(...u16(width), ...u16(height));
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, palette.length))));
  bytes.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  const tableSize = 1 << bits;
  for (let i = 0; i < tableSize; i++) {
    const c = palette[i] || [0, 0, 0];
    bytes.push(c[0], c[1], c[2]);
  }
  if (loop) {
    bytes.push(0x21, 0xff, 0x0b);
    for (const ch of 'NETSCAPE2.0') bytes.push(ch.charCodeAt(0));
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  }
  const minCodeSize = Math.max(2, bits);
  for (const { indices, delay } of frames) {
    bytes.push(0x21, 0xf9, 0x04, 0x04, ...u16(Math.max(2, Math.round(delay ?? delayCs))), 0x00, 0x00);
    bytes.push(0x2c, ...u16(0), ...u16(0), ...u16(width), ...u16(height), 0x00);
    bytes.push(minCodeSize);
    bytes.push(...blocks(lzwEncode(indices, minCodeSize)));
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

// ---------- public: frames of a document -> GIF blob ----------
export async function exportFramesGif(store, { scale = 1, loop = true, onProgress } = {}) {
  const frames = store.frames();
  if (frames.length < 1) return { ok: false, reason: 'noFrames' };
  const base = store.doc;
  const width = Math.max(2, Math.round(base.width * scale));
  const height = Math.max(2, Math.round(base.height * scale));
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });

  const painted = [];
  for (let i = 0; i < frames.length; i++) {
    let doc = null;
    try { doc = validateDocument(JSON.parse(JSON.stringify(frames[i].snap))); } catch { doc = null; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (doc) {
      renderDocument(doc, ctx, { scale: Math.min(width / doc.width, height / doc.height) });
      // Same animated grain the video path paints, seeded per frame.
      const grain = Math.max(0, Math.min(100, Number(store.doc.fxGrain) || 0));
      if (grain > 0) paintGrain(ctx, width, height, grain, grainSeed(i, 0));
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
    }
    painted.push(ctx.getImageData(0, 0, width, height).data);
    onProgress?.(i + 1, frames.length);
    // Yield each frame: a synchronous loop here froze the page (no progress, no cancel).
    await yieldToUi();
  }
  // A GIF whose frames all came out blank is not a GIF of the design: report it, don't hand back
  // a black file and call it exported.
  const coverages = painted.map((data) => coverageOf(data));
  const verdict = judgeFrames(coverages, Math.max(...coverages, 0));
  if (verdict.emptyRender && verdict.count) {
    return { ok: false, reason: 'emptyRender', message: verdict.reason, frames: verdict.count, coverage: coverages };
  }

  const palette = buildPalette(histogram(painted));
  const nearest = nearestCache(palette);
  const encoded = painted.map((data, i) => {
    const indices = new Uint8Array(width * height);
    for (let p = 0, q = 0; q < indices.length; p += 4, q++) {
      // GIF has no alpha: a transparent pixel takes the palette colour behind it,
      // so translucent designs flatten onto black instead of turning invisible.
      const a = data[p + 3] / 255;
      const r = Math.round(data[p] * a);
      const g = Math.round(data[p + 1] * a);
      const b = Math.round(data[p + 2] * a);
      indices[q] = nearest(r, g, b);
    }
    return { indices, delay: Math.max(2, Math.round((Number(frames[i].duration) || 200) / 10)) };
  });

  const bytes = encodeGif({ width, height, palette, frames: encoded, delayCs: 20, loop });
  return {
    ok: true,
    blob: new Blob([bytes], { type: 'image/gif' }),
    bytes: bytes.length,
    width,
    height,
    frames: frames.length,
    coverage: coverages,
    colors: palette.length
  };
}

// ---------- public: a video layer's moving part -> GIF blob ----------
// The clip is sampled at a fixed rate (each sample is a real seek), the composition is rendered per
// sample, and the existing encoder writes the GIF. No server, no extra package.
export async function exportVideoClipGif(store, { fps = 6, loop = true, onProgress, scale = 1 } = {}) {
  const { sampleClipFrames } = await import('./video-layer-engine.js');
  const sampled = await sampleClipFrames(store, null, { fps, onProgress, scale });
  if (!sampled.ok) return sampled;
  const { frames, width, height, delayCs } = sampled;
  const palette = buildPalette(histogram(frames));
  const nearest = nearestCache(palette);
  const encoded = frames.map((data) => {
    const indices = new Uint8Array(width * height);
    for (let p = 0, q = 0; q < indices.length; p += 4, q++) {
      const a = data[p + 3] / 255;
      const r = Math.round(data[p] * a);
      const g = Math.round(data[p + 1] * a);
      const b = Math.round(data[p + 2] * a);
      indices[q] = nearest(r, g, b);
    }
    return { indices, delay: delayCs };
  });
  const bytes = encodeGif({ width, height, palette, frames: encoded, delayCs, loop });
  return { ok: true, blob: new Blob([bytes], { type: 'image/gif' }), bytes: bytes.length, width, height, frames: frames.length, colors: palette.length };
}
