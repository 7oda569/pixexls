// Smart Object Engine — an image layer that keeps its source.
// Layers sharing a smart source update together, and replacing the source never
// re-compresses the pixels already on the canvas.
import { makeId } from './document-engine.js';

export function ensureRegistry(doc) {
  if (!doc.smartObjects || typeof doc.smartObjects !== 'object') doc.smartObjects = {};
  return doc.smartObjects;
}

export function imageOpOf(layer) {
  return (layer.ops || []).find((op) => op.type === 'image') || null;
}

export function isSmart(layer) {
  return !!(layer && layer.smartId);
}

export function convertToSmart(doc, layer) {
  const op = imageOpOf(layer);
  if (!op) return null;
  const registry = ensureRegistry(doc);
  const id = makeId('smart');
  registry[id] = { src: op.src, w: op.w || layer.w, h: op.h || layer.h, rev: 0 };
  layer.smartId = id;
  return id;
}

// Replacing the source rewrites every layer that shares this smart object.
export function replaceSmartSource(doc, smartId, src, naturalW, naturalH) {
  const registry = ensureRegistry(doc);
  const entry = registry[smartId];
  if (!entry) return 0;
  entry.src = src;
  entry.w = naturalW;
  entry.h = naturalH;
  entry.rev = (entry.rev || 0) + 1;
  let touched = 0;
  for (const layer of doc.layers) {
    if (layer.smartId !== smartId) continue;
    const op = imageOpOf(layer);
    if (!op) continue;
    // keep the layer's current size, but redraw from the new source
    op.src = src;
    layer.rev = (layer.rev || 0) + 1;
    layer._adjKey = '';
    layer._filterKey = '';
    touched += 1;
  }
  return touched;
}

export function resetSmartTransform(layer) {
  layer.x = 0;
  layer.y = 0;
  layer.rotation = 0;
  layer.scaleX = 1;
  layer.scaleY = 1;
  return layer;
}

export function detachSmart(layer) {
  delete layer.smartId;
  return layer;
}
