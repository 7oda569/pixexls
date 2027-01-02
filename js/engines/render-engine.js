// Render Engine — composites layers with transforms, opacity and blend modes.
import { ensureCanvas, makeCanvas } from './canvas-factory.js';
import { paintGrain, grainSeed } from './grain-engine.js';
import { hasMask, renderMask } from './mask-engine.js';
import { replayOps } from './paint-engine.js';
import { adjustedCanvas, gradientTinted, applyAdjust, isIdentity } from './color-engine.js';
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

// Cache budget (req. 114). Every layer keeps one cached canvas so a frame does not re-render it; at
// 1080x1080 that is 4MB per layer, and nothing used to give it back. The budget is counted in pixels
// (4 bytes each) and the least recently drawn layers give their canvas back first. Dropping a cache is
// safe: the next draw rebuilds it from the layer's own data, so the picture never changes — it only
// costs a rebuild for the layer that was dropped.
let cacheBudgetPx = 40 * 1000 * 1000; // ~160MB of canvas
const lastDrawn = new WeakMap();
let drawTick = 0;

export function setCacheBudget(px) {
  const n = Number(px);
  if (Number.isFinite(n) && n > 0) cacheBudgetPx = n;
  return cacheBudgetPx;
}

export function getCacheBudget() {
  return cacheBudgetPx;
}

const cacheCanvasOf = (layer) => CACHE_KEYS.find((k) => layer && layer[k] && typeof layer[k].getContext === 'function');

export function cacheStats(layers = []) {
  let px = 0;
  let cached = 0;
  for (const layer of layers) {
    const key = cacheCanvasOf(layer);
    if (!key) continue;
    px += (layer[key].width || 0) * (layer[key].height || 0);
    cached += 1;
  }
  return { px, cached, budget: cacheBudgetPx };
}

// Give back the least recently drawn caches until the document fits the budget again. Layers that are
// hidden or not on screen go first: they cost the least to rebuild.
export function trimCaches(layers = []) {
  const stats = cacheStats(layers);
  if (stats.px <= cacheBudgetPx) return { dropped: 0, px: stats.px };
  const order = [...layers].filter((l) => cacheCanvasOf(l))
    .sort((a, b) => (lastDrawn.get(a) || 0) - (lastDrawn.get(b) || 0));
  let dropped = 0;
  for (const layer of order) {
    if (cacheStats(layers).px <= cacheBudgetPx) break;
    const key = cacheCanvasOf(layer);
    if (key) { delete layer[key]; dropped += 1; }
  }
  return { dropped, px: cacheStats(layers).px };
}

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
  if (!layer.visible || layer.groupHidden) return;
  lastDrawn.set(layer, (drawTick += 1));
  const bitmap = layerBitmap(layer);
  // A layer whose picture has not decoded yet hands back an empty canvas. Drawing it throws and takes the
  // whole frame down; skipping it costs one frame of that layer and nothing else.
  if (!bitmap || !bitmap.width || !bitmap.height) return;
  const w = layer.w, h = layer.h;
  const pad = bitmap._effectsPad || 0;
  // A layer with keys is drawn at its pose for this moment; everything else uses its own values.
  const pose = layerAnimated(layer) ? layerPoseAt(layer, renderTimeMs) : null;
  const px = pose ? pose.x : layer.x;
  const py = pose ? pose.y : layer.y;
  const rot = pose ? pose.rotation : layer.rotation;
  const sx = pose ? pose.scaleX : (layer.scaleX || 1);
  const sy = pose ? pose.scaleY : (layer.scaleY || 1);
  // The group's opacity multiplies the layer's own; its blend only takes over when the layer is normal,
  // so a layer that already says "multiply" is not overruled by its folder.
  const groupOpacity = layer.groupOpacity == null ? 1 : Math.max(0, Math.min(1, layer.groupOpacity));
  const alpha = (pose ? pose.opacity : layer.opacity) * groupOpacity;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const blend = layer.blend && layer.blend !== 'normal' ? layer.blend : (layer.groupBlend || 'normal');
  ctx.globalCompositeOperation = blend === 'normal' ? 'source-over' : blend;
  ctx.translate(px + w / 2, py + h / 2);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(sx, sy);
  ctx.drawImage(bitmap, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2);
  ctx.restore();
}


// An adjustment layer over the pixels already drawn. `x/y/w/h` limit it to a region; the default is the
// whole canvas. Its opacity mixes the corrected pixels with the original ones, exactly like a layer.
function drawAdjustmentLayer(ctx, layer, doc, scale) {
  if (layer.visible === false) return;
  const adjust = layer.adjust || {};
  if (isIdentity(adjust)) return;
  const x = Math.max(0, Math.round((Number(layer.x) || 0) * scale));
  const y = Math.max(0, Math.round((Number(layer.y) || 0) * scale));
  const w = Math.round((Number(layer.w) || doc.width) * scale);
  const h = Math.round((Number(layer.h) || doc.height) * scale);
  const cw = Math.round(doc.width * scale), ch = Math.round(doc.height * scale);
  const rw = Math.max(0, Math.min(w, cw - x)), rh = Math.max(0, Math.min(h, ch - y));
  if (!rw || !rh) return;
  let src;
  try { src = ctx.getImageData(x, y, rw, rh); } catch { return; }
  const tmp = makeCanvas(rw, rh);
  tmp.getContext('2d').putImageData(src, 0, 0);
  let fixed = applyAdjust(tmp, adjust);
  // A mask on an adjustment layer decides where the correction lands: white keeps it, black leaves the
  // pixels underneath untouched. That is what turns "brighten the whole design" into "brighten this part".
  if (hasMask(layer)) {
    try {
      const maskCv = renderMask(layer);
      const cut = makeCanvas(rw, rh);
      const cctx = cut.getContext('2d');
      cctx.drawImage(fixed, 0, 0);
      cctx.globalCompositeOperation = 'destination-in';
      cctx.drawImage(maskCv, 0, 0, rw, rh, 0, 0, rw, rh);
      fixed = cut;
    } catch { /* a broken mask must not take the whole frame down */ }
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity == null ? 1 : layer.opacity));
  ctx.globalCompositeOperation = layer.blend && layer.blend !== 'normal' ? layer.blend : 'source-over';
  ctx.drawImage(fixed, 0, 0, fixed.width, fixed.height, x, y, rw, rh);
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
    // An adjustment layer changes what is already on the canvas below it: brightness, contrast,
    // saturation, hue, Levels and Curves applied to the composite, with the layer's own opacity and
    // blend. The layers underneath keep their own pixels — that is what makes it non-destructive.
    if (layer.type === 'adjust') { drawAdjustmentLayer(ctx, layer, doc, scale); continue; }
    if (layer.clipTo) drawLayerClipped(ctx, layer, scale, doc);
    else drawLayer(ctx, layer, scale);
  }
  ctx.restore();
  // Animated grain is a property of the frame, not of a layer, so it is painted after the picture is
  // complete and in device pixels. The seed comes from the time, so the same moment always paints the
  // same grain (a preview and its export match) and the next frame never repeats the last one.
  if (Number(doc.fxGrain) > 0) {
    const gw = Math.max(1, Math.round(doc.width * scale));
    const gh = Math.max(1, Math.round(doc.height * scale));
    const seed = grainSeed(timeMs == null ? 0 : Math.round(timeMs / 16));
    paintGrain(ctx, gw, gh, doc.fxGrain, seed);
  }
  // After the frame, not during it: the picture is already drawn, so dropping a cache here can never
  // change what the user sees — only what the next frame has to rebuild.
  trimCaches(doc.layers);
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
