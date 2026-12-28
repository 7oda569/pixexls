// A video clip as a layer inside the design: the clip lives in IndexedDB (not in the project JSON —
// a 5 MB clip would blow the storage quota in a second), the layer keeps only its id and trim, and
// the canvas draws the element's current frame. Play, pause, loop and mute are plain browser calls.
import { idb } from '../core/idb.js';

const ASSETS = 'videoAssets';
const elements = new Map(); // layer id → HTMLVideoElement
const urls = new Map(); // asset id → object URL
const ready = new Map(); // layer id → true once the element has a frame

function assetStoreAvailable() {
  return idb.available();
}

// idb only knows the project and version stores, so video assets get their own tiny store here.
function openAssets() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open('pixexls', 3);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('open failed'));
  });
}

let dbPromise = null;
function db() {
  if (!dbPromise) dbPromise = openAssets();
  return dbPromise;
}

export function assetStoreName() { return ASSETS; }

export async function saveVideoAsset(id, blob, meta = {}) {
  if (!assetStoreAvailable()) return { ok: false, reason: 'noIdb' };
  try {
    const handle = await db();
    await new Promise((resolve, reject) => {
      const t = handle.transaction(ASSETS, 'readwrite');
      t.objectStore(ASSETS).put({ id, blob, name: meta.name || '', type: blob.type || '', size: blob.size, savedAt: Date.now() });
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });
    return { ok: true, id, size: blob.size };
  } catch {
    return { ok: false, reason: 'idbWrite' };
  }
}

export async function loadVideoAsset(id) {
  if (!assetStoreAvailable()) return null;
  try {
    const handle = await db();
    return await new Promise((resolve, reject) => {
      const t = handle.transaction(ASSETS, 'readonly');
      const req = t.objectStore(ASSETS).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function removeVideoAsset(id) {
  try {
    const handle = await db();
    await new Promise((resolve, reject) => {
      const t = handle.transaction(ASSETS, 'readwrite');
      t.objectStore(ASSETS).delete(id);
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });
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

export function setLayerFlags(layer, { loop, muted }) {
  if (typeof loop === 'boolean') layer.loop = loop;
  if (typeof muted === 'boolean') layer.muted = muted;
  const el = elements.get(layer.id);
  if (el) {
    if (typeof loop === 'boolean') el.loop = loop;
    if (typeof muted === 'boolean') el.muted = muted;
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
