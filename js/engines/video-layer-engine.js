// A video clip as a layer inside the design: the clip lives in IndexedDB (not in the project JSON —
// a 5 MB clip would blow the storage quota in a second), the layer keeps only its id and trim, and
// the canvas draws the element's current frame. Play, pause, loop and mute are plain browser calls.
import { idb } from '../core/idb.js';

const ASSETS = 'videoAssets';
const elements = new Map(); // layer id -> HTMLVideoElement
const urls = new Map(); // asset id -> object URL
const ready = new Map(); // layer id -> true once the element has a frame

export function assetStoreName() { return ASSETS; }

function assetStoreAvailable() {
  return typeof indexedDB !== 'undefined';
}

export async function saveVideoAsset(id, blob, meta = {}) {
  if (!assetStoreAvailable()) return { ok: false, reason: 'noIdb' };
  try {
    await idb.video.put({ id, blob, name: meta.name || '', type: blob.type || '', size: blob.size, savedAt: Date.now() });
    return { ok: true, id, size: blob.size };
  } catch {
    return { ok: false, reason: 'idbWrite' };
  }
}

export async function loadVideoAsset(id) {
  if (!assetStoreAvailable()) return null;
  try {
    return (await idb.video.get(id)) || null;
  } catch {
    return null;
  }
}

export async function removeVideoAsset(id) {
  try {
    await idb.video.remove(id);
    const url = urls.get(id);
    if (url) { URL.revokeObjectURL(url); urls.delete(id); }
    return true;
  } catch {
    return false;
  }
}

export function forgetElement(layerId) {
  const el = elements.get(layerId);
  if (el) {
    try { el.pause(); } catch { /* already stopped */ }
    elements.delete(layerId);
  }
  ready.delete(layerId);
}

// The element behind a layer, loaded once and reused. `onReady` fires when it can draw a frame.
export async function videoElementFor(layer, onReady) {
  if (!layer || layer.type !== 'video' || !layer.assetId) return null;
  const existing = elements.get(layer.id);
  if (existing) {
    if (ready.get(layer.id) && onReady) onReady(existing);
    return existing;
  }
  const record = await loadVideoAsset(layer.assetId);
  if (!record || !record.blob) return null;
  let url = urls.get(layer.assetId);
  if (!url) {
    url = URL.createObjectURL(record.blob);
    urls.set(layer.assetId, url);
  }
  const el = document.createElement('video');
  el.preload = 'auto';
  el.playsInline = true;
  el.loop = layer.loop !== false;
  el.muted = layer.muted !== false;
  el.playbackRate = normalSpeed(layer.speed);
  el.src = url;
  elements.set(layer.id, el);
  const markReady = () => { ready.set(layer.id, true); if (onReady) onReady(el); };
  el.addEventListener('loadeddata', markReady, { once: true });
  el.addEventListener('seeked', () => { ready.set(layer.id, true); if (onReady) onReady(el); });
  try {
    el.load();
    await new Promise((resolve) => {
      if (el.readyState >= 2) { resolve(); return; }
      const done = () => resolve();
      el.addEventListener('loadeddata', done, { once: true });
      setTimeout(done, 2500);
    });
  } catch {
    return el;
  }
  return el;
}

export function isPlaying(layerId) {
  const el = elements.get(layerId);
  return !!el && !el.paused;
}

// Play the piece the layer points at: jump to the in-point, stop at the out-point.
export async function playLayer(layer, onFrame, onEnd) {
  const el = await videoElementFor(layer, onFrame);
  if (!el) return { ok: false, reason: 'notLoaded' };
  el.loop = false;
  el.muted = layer.muted !== false;
  el.playbackRate = normalSpeed(layer.speed);
  el.currentTime = Math.max(0, Number(layer.trimStart) || 0);
  try {
    await el.play();
  } catch {
    return { ok: false, reason: 'playBlocked' };
  }
  const end = Number(layer.trimEnd) || el.duration || 0;
  const watch = () => {
    if (el.paused) return;
    if (onFrame) onFrame(el);
    if (end && el.currentTime >= end - 0.03) {
      if (layer.loop !== false) {
        el.currentTime = Math.max(0, Number(layer.trimStart) || 0);
        requestAnimationFrame(watch);
        return;
      }
      el.pause();
      if (onEnd) onEnd(el);
      return;
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  return { ok: true };
}

export function pauseLayer(layerId) {
  const el = elements.get(layerId);
  if (el) el.pause();
  return !!el;
}

export const VIDEO_SPEEDS = [0.5, 1, 1.5, 2];

// Playback speed is stored on the layer so it travels with the project, and pushed onto the
// live element so the canvas shows the new speed immediately.
export function normalSpeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0.25, Math.min(4, Math.round(n * 100) / 100));
}

export function setLayerFlags(layer, { loop, muted, speed }) {
  if (typeof loop === 'boolean') layer.loop = loop;
  if (typeof muted === 'boolean') layer.muted = muted;
  if (speed != null) layer.speed = normalSpeed(speed);
  const el = elements.get(layer.id);
  if (el) {
    if (typeof loop === 'boolean') el.loop = loop;
    if (typeof muted === 'boolean') el.muted = muted;
    el.playbackRate = normalSpeed(layer.speed);
  }
}

// The frame the canvas should draw right now: the live frame when one is decoded, otherwise the
// poster (a still taken when the clip was imported), otherwise nothing.
export function videoFrameSource(layer) {
  const el = elements.get(layer.id);
  if (el && ready.get(layer.id) && el.readyState >= 2 && el.videoWidth) return el;
  return null;
}

// A still canvas of the layer's current frame — used by flatten/export, which draw synchronously.
export function videoFrameCanvas(layer, width = null, height = null) {
  const source = videoFrameSource(layer);
  const w = Math.max(1, Math.round(width || layer.w || 640));
  const h = Math.max(1, Math.round(height || layer.h || 360));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (source) {
    ctx.drawImage(source, 0, 0, w, h);
    return canvas;
  }
  if (layer.poster) {
    const img = new Image();
    img.src = layer.poster;
    if (img.complete && img.naturalWidth) { ctx.drawImage(img, 0, 0, w, h); return canvas; }
    return canvas;
  }
  return canvas;
}

// Grab a still from the clip at a given second — the poster, and the frame the user wants as a
// plain image layer.
export async function stillFromAsset(assetId, seconds = 0, size = null) {
  const record = await loadVideoAsset(assetId);
  if (!record || !record.blob) return { ok: false, reason: 'missing' };
  let url = urls.get(assetId);
  if (!url) {
    url = URL.createObjectURL(record.blob);
    urls.set(assetId, url);
  }
  const el = document.createElement('video');
  el.preload = 'auto';
  el.muted = true;
  el.playsInline = true;
  el.src = url;
  await new Promise((resolve) => {
    el.addEventListener('loadeddata', resolve, { once: true });
    setTimeout(resolve, 2500);
  });
  try {
    await new Promise((resolve) => {
      el.addEventListener('seeked', resolve, { once: true });
      el.currentTime = Math.max(0, Math.min(el.duration || 0, Number(seconds) || 0));
      setTimeout(resolve, 1500);
    });
  } catch {
    return { ok: false, reason: 'seek' };
  }
  const w = size?.width || el.videoWidth || 640;
  const h = size?.height || el.videoHeight || 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(el, 0, 0, w, h);
  return { ok: true, dataUrl: canvas.toDataURL('image/png'), width: w, height: h, duration: el.duration || 0 };
}

export function videoLayerMeta(el) {
  return {
    duration: Math.round((el?.duration || 0) * 100) / 100,
    width: el?.videoWidth || 0,
    height: el?.videoHeight || 0
  };
}

// ---------- exporting the moving part ----------
// The still export cannot carry motion, so the moving part gets its own export: the composition is
// drawn onto a canvas in real time while the clip plays, and the canvas is recorded. No server, no
// extra package — just the browser's own recorder.
export function pickRecordMime() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') return '';
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return candidates.find((t) => window.MediaRecorder.isTypeSupported(t)) || '';
}

export async function recordVideoClip(store, layer = null, { onProgress, scale = 1 } = {}) {
  const target = layer || (store.doc.layers || []).find((l) => l.type === 'video');
  if (!target) return { ok: false, reason: 'noVideoLayer' };
  const mime = pickRecordMime();
  if (!mime) return { ok: false, reason: 'noRecorder' };
  const el = await videoElementFor(target);
  if (!el) return { ok: false, reason: 'notLoaded' };
  const { renderDocument } = await import('./render-engine.js');
  const factor = Math.max(0.25, Math.min(1, Number(scale) || 1));
  const w = Math.max(2, Math.round(store.doc.width * factor));
  const h = Math.max(2, Math.round(store.doc.height * factor));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
  const stopped = new Promise((resolve) => { rec.onstop = resolve; });
  const start = Math.max(0, Number(target.trimStart) || 0);
  const end = Number(target.trimEnd) || el.duration || 0;
  const length = Math.max(0.2, end - start);
  const startedAt = Date.now();
  const wasMuted = el.muted;
  const wasLooping = el.loop;
  el.pause();
  await new Promise((resolve) => {
    el.addEventListener('seeked', resolve, { once: true });
    el.currentTime = start;
    setTimeout(resolve, 800);
  });
  el.loop = false;
  el.muted = true;
  rec.start(120);
  try { await el.play(); } catch { /* keep recording the composition as it stands */ }
  await new Promise((resolve) => {
    const draw = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (store.doc.background === 'color') { ctx.fillStyle = store.doc.backgroundColor; ctx.fillRect(0, 0, w, h); }
      renderDocument(store.doc, ctx, { scale: factor });
      if (onProgress) onProgress({ progress: Math.min(1, elapsed / length), elapsed });
      if (elapsed >= length || el.ended) { resolve(); return; }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
  el.pause();
  // Put the layer back the way the user left it: exporting is not a settings change.
  el.muted = wasMuted;
  el.loop = wasLooping;
  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  const blob = new Blob(chunks, { type: mime });
  return { ok: true, blob, mime, seconds: Math.round((Date.now() - startedAt) / 100) / 10, bytes: blob.size };
}

// Sample the clip at a fixed rate and hand the frames back as ImageData — the GIF encoder in
// gif-engine turns these into a real animated GIF.
export async function sampleClipFrames(store, layer = null, { fps = 6, onProgress, scale = 1 } = {}) {
  const target = layer || (store.doc.layers || []).find((l) => l.type === 'video');
  if (!target) return { ok: false, reason: 'noVideoLayer' };
  const el = await videoElementFor(target);
  if (!el) return { ok: false, reason: 'notLoaded' };
  const { renderDocument } = await import('./render-engine.js');
  const factor = Math.max(0.25, Math.min(1, Number(scale) || 1));
  const w = Math.max(2, Math.round(store.doc.width * factor));
  const h = Math.max(2, Math.round(store.doc.height * factor));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const start = Math.max(0, Number(target.trimStart) || 0);
  const end = Number(target.trimEnd) || el.duration || 0;
  const length = Math.max(0.2, end - start);
  const count = Math.max(2, Math.min(120, Math.round(length * fps)));
  const frames = [];
  const wasPlaying = !el.paused;
  el.pause();
  for (let i = 0; i < count; i += 1) {
    const at = start + (length * i) / (count - 1);
    await new Promise((resolve) => {
      el.addEventListener('seeked', resolve, { once: true });
      el.currentTime = Math.min(at, Math.max(0, (el.duration || at) - 0.01));
      setTimeout(resolve, 600);
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (store.doc.background === 'color') { ctx.fillStyle = store.doc.backgroundColor; ctx.fillRect(0, 0, w, h); }
    renderDocument(store.doc, ctx, { scale: factor });
    frames.push(ctx.getImageData(0, 0, w, h).data);
    if (onProgress) onProgress({ progress: (i + 1) / count, frame: i + 1, count });
  }
  if (wasPlaying) { try { await el.play(); } catch { /* leave it paused */ } }
  return { ok: true, frames, width: w, height: h, delayCs: Math.max(2, Math.round(100 / fps)), seconds: length };
}
