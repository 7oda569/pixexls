// Render Engine — composites layers with transforms, opacity and blend modes.
import { ensureCanvas } from './canvas-factory.js';
import { replayOps } from './paint-engine.js';
import { adjustedCanvas, gradientTinted } from './color-engine.js';
import { filteredCanvas } from './filter-engine.js';
import { localEditsApplied } from './local-edit.js';
import { maskedCanvas } from './mask-engine.js';
import { renderTextOnPath } from './text-path-engine.js';
import { renderTextLayer } from './text-engine.js';
import { renderShapeLayer } from './shape-engine.js';
import { renderPathLayer } from './path-engine.js';
import { applyEffects } from './effects-engine.js';
import { gradientStyle } from './shape-engine.js';
// Circular on purpose: clip-engine renders the clip layer through this module's drawLayer, and the
// functions are only called after both modules are evaluated, so the cycle is safe.
import { drawLayerClipped } from './clip-engine.js';
import { videoFrameCanvas } from './video-layer-engine.js';
import { scene3dCanvas } from './scene3d-layer.js';
import { layerPoseAt, layerAnimated } from './keyframe-engine.js';

// The moment being drawn. The canvas sets it once per paint; the MP4 exporter sets it per frame,
// which is what turns an animated 3D layer into a moving video.
let renderTimeMs = 0;
export function setRenderTime(ms) { renderTimeMs = Number(ms) || 0; }
export function getRenderTime() { return renderTimeMs; }

// Cached canvases do not survive JSON (copy/paste, duplicate, project load): a
// cloned canvas is a plain {} that is still truthy. Drop anything that is not a
// real canvas before rendering.
const CACHE_KEYS = ['canvas', 'bitmap', '_shapeCanvas', '_textCanvas', '_pathCanvas', '_rasterCanvas'];

export function sanitizeLayerCaches(layer) {
  if (!layer) return layer;
  for (const key of Object.keys(layer)) {
    const value = layer[key];
    const looksCached = CACHE_KEYS.includes(key) || /Canvas$/.test(key);
    if (looksCached && value && typeof value.getContext !== 'function') {
      delete layer[key];
      if (key === '_shapeCanvas') delete layer._shapeKey;
    }
  }
  return layer;
}

// A shallow copy with the adjustment values of this moment. The copy has no cached canvases, so
// the adjustment recomputes instead of returning a stale one.
function posedAdjust(layer) {
  const pose = layerPoseAt(layer, renderTimeMs);
  return {
    ...layer,
    adjust: {
      ...(layer.adjust || {}),
      brightness: pose.brightness,
      contrast: pose.contrast,
      saturation: pose.saturation
    }
  };
}

export function layerBitmap(layer) {
  sanitizeLayerCaches(layer);
  let base;
  // A text layer bound to a path follows the curve instead of a straight box.
  if (layer.type === 'text' && layer.textPath && (layer.textPath.nodes || []).length > 1) base = renderTextOnPath(layer, { width: layer.w, height: layer.h });
  else if (layer.type === 'text') base = renderTextLayer(layer);
  else if (layer.type === 'shape') base = renderShapeLayer(layer);
  else if (layer.type === 'path') base = renderPathLayer(layer);
  else if (layer.type === 'video') base = videoFrameCanvas(layer);
  else if (layer.type === 'scene3d') base = scene3dCanvas(layer, renderTimeMs, Math.max(layer.w || 0, layer.h || 0));
  else {
    // A layer copied through JSON can hold a truthy non-canvas here — rebuild it.
    if (!layer.canvas || typeof layer.canvas.getContext !== 'function') replayOps(layer);
    base = ensureCanvas(layer);
    if (!base || typeof base.getContext !== 'function') return null;
  }
  if (!base || typeof base.getContext !== 'function') return null;
  // A keyed layer can also animate brightness/contrast/saturation, so the adjustment step reads
  // the values for this moment instead of the layer's stored ones.
  const posed = layerAnimated(layer) ? posedAdjust(layer) : layer;
  // Raster gradient tint paints over the layer's own pixels, then adjustments follow.
  const tinted = layer.type === 'raster' ? gradientTinted(posed, base) : base;
  // Colour adjustments and filters apply to every layer type, then the layer mask.
  const adjusted = adjustedCanvas(posed, tinted);
  const filtered = filteredCanvas(posed, adjusted);
  // Local edits sit after the layer's own adjustment and filters, before its mask: they change part
  // of the picture, and the layer mask still decides what exists at all (req. 20).
  const localEdited = localEditsApplied(posed, filtered);
  const masked = maskedCanvas(posed, localEdited);
  return applyEffects(posed, masked);
}

export function drawLayer(ctx, layer, scale = 1) {
  // Only an explicit false hides a layer: a layer restored from JSON without the field must still draw.
  if (layer.visible === false || layer.groupHidden) return;
  const bitmap = layerBitmap(layer);
  if (!bitmap) return;
  const w = layer.w, h = layer.h;
  const pad = bitmap._effectsPad || 0;
  // A layer with keys is drawn at its pose for this moment; everything else uses its own values.
  const pose = layerAnimated(layer) ? layerPoseAt(layer, renderTimeMs) : null;
  const px = pose ? pose.x : layer.x;
  const py = pose ? pose.y : layer.y;
  // Every one of these falls back to its neutral value. A missing number here becomes NaN, and a NaN
  // in the transform makes the whole drawImage a silent no-op — content disappearing from an export.
  const rot = Number(pose ? pose.rotation : layer.rotation) || 0;
  const sx = Number(pose ? pose.scaleX : layer.scaleX) || 1;
  const sy = Number(pose ? pose.scaleY : layer.scaleY) || 1;
  // A layer whose opacity was never set must still draw. Math.min(1, undefined) is NaN, and a NaN
  // globalAlpha makes every drawImage a no-op — that is how a text layer vanished from an export.
  const alpha = pose ? pose.opacity : layer.opacity;
  ctx.save();
  ctx.globalAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  ctx.globalCompositeOperation = (!layer.blend || layer.blend === 'normal') ? 'source-over' : layer.blend;
  ctx.translate(px + w / 2, py + h / 2);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(sx, sy);
  ctx.drawImage(bitmap, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  ctx.restore();
}

export function renderDocument(doc, ctx, { scale = 1, withBackground = true, timeMs = null } = {}) {
  if (timeMs != null) setRenderTime(timeMs);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, doc.width, doc.height);
  if (withBackground && (doc.background === 'color' || doc.background === 'gradient')) {
    const grad = doc.background === 'gradient'
      ? gradientStyle(ctx, { gradient: doc.gradient }, doc.width, doc.height)
      : null;
    ctx.fillStyle = grad || doc.backgroundColor;
    ctx.fillRect(0, 0, doc.width, doc.height);
  }
  for (const layer of doc.layers) {
    if (layer.clipTo) drawLayerClipped(ctx, layer, scale, doc);
    else drawLayer(ctx, layer, scale);
  }
  ctx.restore();
}

// Layer bounds in document space (used by the transform overlay).
export function layerBounds(layer) {
  const w = layer.w, h = layer.h;
  const cx = layer.x + w / 2, cy = layer.y + h / 2;
  const sx = layer.scaleX || 1, sy = layer.scaleY || 1;
  const rad = ((layer.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => {
    const x = px * sx, y = py * sy;
    return { x: cx + x * cos - y * sin, y: cy + x * sin + y * cos };
  });
  return { cx, cy, corners };
}
