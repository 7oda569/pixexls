// Clip engine — a layer can be clipped to another layer's shape (text, shape, path or raster).
// The clip shape is rendered where it sits on the canvas, so moving or editing it updates the
// clipped layer instead of baking a one-time mask.
import { makeCanvas } from './canvas-factory.js';
import { drawLayer, layerBitmap } from './render-engine.js';

export function findLayerById(doc, id) {
  if (!doc || !id) return null;
  return (doc.layers || []).find((l) => l.id === id) || null;
}

// The layer drawn through its clip shape, or the plain bitmap when there is nothing to clip to.
export function clippedBitmap(layer, doc) {
  const plain = layerBitmap(layer);
  if (!plain || !layer.clipTo) return plain;
  const clipLayer = findLayerById(doc, layer.clipTo);
  if (!clipLayer || clipLayer.id === layer.id || clipLayer.visible === false) return plain;
  const out = makeCanvas(layer.w, layer.h);
  const ctx = out.getContext('2d');
  ctx.drawImage(plain, 0, 0);
  // Draw the clip shape into this layer's own space, then keep only the pixels it covers.
  const mask = makeCanvas(layer.w, layer.h);
  const mctx = mask.getContext('2d');
  mctx.save();
  mctx.translate(-layer.x, -layer.y);
  drawLayer(mctx, clipLayer, 1);
  mctx.restore();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  return out;
}

export function drawLayerClipped(ctx, layer, scale, doc) {
  if (!layer.clipTo) return drawLayer(ctx, layer, scale);
  const bitmap = clippedBitmap(layer, doc);
  if (!bitmap) return undefined;
  const w = layer.w, h = layer.h;
  const pad = bitmap._effectsPad || 0;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  ctx.globalCompositeOperation = layer.blend === 'normal' ? 'source-over' : layer.blend;
  ctx.translate(layer.x + w / 2, layer.y + h / 2);
  if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.scale(layer.scaleX || 1, layer.scaleY || 1);
  ctx.drawImage(bitmap, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  ctx.restore();
  return undefined;
}

// How many pixels of the layer survive the clip — used by the panel and the tests.
export function clipCoverage(layer, doc) {
  const bitmap = clippedBitmap(layer, doc);
  if (!bitmap) return 0;
  const data = bitmap.getContext('2d').getImageData(0, 0, bitmap.width, bitmap.height).data;
  let hit = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 8) hit += 1;
  return hit;
}
