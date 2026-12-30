// Asset health (req. 280): find the layers whose picture cannot be drawn any more, and give each
// one a way out. Everything in a project is stored inline as a data URL, so "missing" here means
// the bytes are gone, truncated or unreadable — which shows up to the designer as a blank layer
// with no explanation. The scan says which, and the fixes never guess: re-link a file, drop in a
// clearly-marked placeholder, or delete the layer.
import { ensureRegistry } from './smart-object-engine.js';
import { fontAvailable } from './resource-registry.js';

const MAX_CHECKED = 80;
const DECODE_TIMEOUT = 2500;

// A smart layer whose registry entry is gone has nothing to replace: the entry itself has to come
// back before the layer can draw again.
function setSmartBytes(store, layer, url, w, h) {
  const registry = ensureRegistry(store.doc);
  if (registry[layer.smartId]) {
    store.replaceSmart(layer.id, url, w || 1024, h || 1024);
    return;
  }
  registry[layer.smartId] = { src: url, w: w || 1024, h: h || 1024, rev: 0 };
  store.commit('relink-asset');
  store.bus?.emit('doc:changed', store.doc);
}

function firstImageOp(layer) {
  return (layer?.ops || []).find((op) => op && op.type === 'image') || null;
}

function isData(src, kind) {
  return typeof src === 'string' && src.startsWith(`data:${kind}/`);
}

function decodeImage(src) {
  return new Promise((resolve) => {
    if (typeof src !== 'string' || !src) return resolve(false);
    const img = new Image();
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    const timer = setTimeout(() => finish(false), DECODE_TIMEOUT);
    img.onload = () => { clearTimeout(timer); finish(img.naturalWidth > 0 && img.naturalHeight > 0); };
    img.onerror = () => { clearTimeout(timer); finish(false); };
    img.src = src;
  });
}

function decodeVideo(src) {
  return new Promise((resolve) => {
    if (typeof src !== 'string' || !src) return resolve(false);
    const v = document.createElement('video');
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    const timer = setTimeout(() => finish(false), DECODE_TIMEOUT);
    v.preload = 'metadata';
    v.onloadedmetadata = () => { clearTimeout(timer); finish(v.videoWidth > 0); };
    v.onerror = () => { clearTimeout(timer); finish(false); };
    v.src = src;
  });
}

// What each layer needs in order to paint, and whether that thing still works.
export async function scanAssets(doc) {
  const layers = Array.isArray(doc?.layers) ? doc.layers : [];
  const registry = doc?.smartObjects || {};
  const fonts = new Set((doc?.fonts || []).map((f) => String(f && f.family || f).toLowerCase()));
  const problems = [];
  let checked = 0;
  for (const layer of layers) {
    if (checked >= MAX_CHECKED) break;
    const name = layer.name || layer.id;
    if (layer.smartId) {
      checked += 1;
      const entry = registry[layer.smartId];
      if (!entry || !entry.src) {
        problems.push({ layerId: layer.id, name, kind: 'smart', reason: 'missingSource', detail: 'smartRegistry entry is gone' });
        continue;
      }
      if (!(await decodeImage(entry.src))) {
        problems.push({ layerId: layer.id, name, kind: 'smart', reason: 'unreadable', detail: 'registry image does not decode' });
      }
      continue;
    }
    // A picture layer is a raster layer whose ops carry the image: the bytes live on the op.
    if (Array.isArray(layer.ops) && layer.ops.length) {
      for (let i = 0; i < layer.ops.length; i += 1) {
        const op = layer.ops[i];
        if (!op || op.type !== 'image') continue;
        checked += 1;
        const where = { layerId: layer.id, name, kind: 'image', opIndex: i };
        if (!op.src) problems.push({ ...where, reason: 'missingSource', detail: 'no src on the image op' });
        else if (!isData(op.src, 'image')) problems.push({ ...where, reason: 'external', detail: 'points outside the project file' });
        else if (!(await decodeImage(op.src))) problems.push({ ...where, reason: 'unreadable', detail: 'image does not decode' });
      }
      continue;
    }
    if (layer.type === 'image') {
      checked += 1;
      if (!layer.src) problems.push({ layerId: layer.id, name, kind: 'image', reason: 'missingSource', detail: 'no src' });
      else if (!isData(layer.src, 'image')) problems.push({ layerId: layer.id, name, kind: 'image', reason: 'external', detail: 'points outside the project file' });
      else if (!(await decodeImage(layer.src))) problems.push({ layerId: layer.id, name, kind: 'image', reason: 'unreadable', detail: 'image does not decode' });
      continue;
    }
    if (layer.type === 'video') {
      checked += 1;
      if (!layer.src) problems.push({ layerId: layer.id, name, kind: 'video', reason: 'missingSource', detail: 'no src' });
      else if (!(await decodeVideo(layer.src))) problems.push({ layerId: layer.id, name, kind: 'video', reason: 'unreadable', detail: 'video does not load' });
      continue;
    }
    // Text layers keep the family in `font`; `fontFamily` was never written by any layer, so this check
    // could not fire at all. Both names are accepted so old documents still count.
    const family = String(layer.font || layer.fontFamily || '').trim();
    if (layer.type === 'text' && family && !(fonts.has(family.toLowerCase()) || fontAvailable(family))) {
      problems.push({ layerId: layer.id, name, kind: 'font', reason: 'missingFont', detail: `font "${family}" is not in the project`, warnOnly: true });
    }
  }
  return { checked, problems, total: layers.length };
}

// A placeholder that is obviously a placeholder: stripes plus the layer's own name, so nobody
// ships it thinking the real picture came back.
export function placeholderDataUrl(name, w = 512, h = 512) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(16, Math.round(w));
  cv.height = Math.max(16, Math.round(h));
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = '#3d4552';
  ctx.lineWidth = Math.max(2, cv.width / 90);
  for (let x = -cv.height; x < cv.width; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + cv.height, cv.height);
    ctx.stroke();
  }
  const label = String(name || '').slice(0, 22);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, cv.height / 2 - 34, cv.width, 68);
  ctx.fillStyle = '#e6edf3';
  ctx.font = `600 ${Math.max(14, Math.round(cv.width / 22))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cv.width / 2, cv.height / 2);
  return cv.toDataURL('image/png');
}

// Re-link: the picked file becomes the layer's bytes, and the layer keeps its place and size.
export async function relinkLayer(store, layerId, file) {
  if (!file) return { ok: false, reason: 'noFile' };
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('read failed'));
    fr.readAsDataURL(file);
  }).catch(() => '');
  if (!dataUrl) return { ok: false, reason: 'readFailed' };
  const layer = (store.doc.layers || []).find((l) => l.id === layerId);
  if (!layer) return { ok: false, reason: 'noLayer' };
  if (layer.smartId) {
    setSmartBytes(store, layer, dataUrl, layer.w, layer.h);
  } else {
    const ok = await decodeImage(dataUrl);
    if (!ok) return { ok: false, reason: 'notAnImage' };
    const target = firstImageOp(layer);
    if (target) {
      target.src = dataUrl;
      store.commit('relink-asset');
      store.bus?.emit('doc:changed', store.doc);
    } else {
      store.updateLayer(layerId, { src: dataUrl }, { label: 'relink-asset', coalesce: false });
    }
  }
  return { ok: true, bytes: dataUrl.length };
}

export function usePlaceholder(store, layerId) {
  const layer = (store.doc.layers || []).find((l) => l.id === layerId);
  if (!layer) return { ok: false, reason: 'noLayer' };
  const url = placeholderDataUrl(layer.name, layer.w || 512, layer.h || 512);
  if (layer.smartId) setSmartBytes(store, layer, url, layer.w || 512, layer.h || 512);
  else {
    const target = firstImageOp(layer);
    if (target) {
      target.src = url;
      store.commit('asset-placeholder');
      store.bus?.emit('doc:changed', store.doc);
    } else {
      store.updateLayer(layerId, { src: url }, { label: 'asset-placeholder', coalesce: false });
    }
  }
  return { ok: true };
}

export function dropLayer(store, layerId) {
  const r = store.deleteLayer(layerId);
  return r && r.ok === false ? r : { ok: true };
}
