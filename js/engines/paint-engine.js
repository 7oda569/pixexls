// Paint Engine — raster layers are a replayable list of ops (non-destructive, req. 287).
// Replaying ops rebuilds any layer bitmap, which is what makes undo cheap and safe.
import { ensureCanvas } from './canvas-factory.js';

const imageCache = new Map();
const pending = new Set();

export function loadImage(src) {
  if (!src) return null;
  const hit = imageCache.get(src);
  if (hit && hit.complete && hit.naturalWidth) return hit;
  if (!pending.has(src)) {
    pending.add(src);
    const img = new Image();
    img.onload = () => { pending.delete(src); };
    img.onerror = () => { pending.delete(src); imageCache.delete(src); };
    img.src = src;
    imageCache.set(src, img);
  }
  const img = imageCache.get(src);
  return img && img.complete && img.naturalWidth ? img : null;
}

export function isImageReady(src) {
  return !!loadImage(src);
}

export function drawStroke(ctx, op, selectionPath) {
  const pts = op.points || [];
  if (!pts.length) return;
  ctx.save();
  if (selectionPath) ctx.clip(selectionPath, 'evenodd');
  ctx.globalCompositeOperation = op.type === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity));
  const paint = op.type === 'eraser' ? '#000000' : op.color;
  ctx.strokeStyle = paint;
  ctx.fillStyle = paint;
  ctx.lineWidth = Math.max(1, op.size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const blur = (1 - op.hardness) * op.size * 0.3;
  if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(0.5, op.size / 2), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

// Live drawing: paint only the newest segment so a finger move stays instant.
export function drawSegment(ctx, op, from, to, selectionPath) {
  ctx.save();
  if (selectionPath) ctx.clip(selectionPath, 'evenodd');
  ctx.globalCompositeOperation = op.type === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity));
  const paint = op.type === 'eraser' ? '#000000' : op.color;
  ctx.strokeStyle = paint;
  ctx.fillStyle = paint;
  ctx.lineWidth = Math.max(1, op.size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const blur = (1 - op.hardness) * op.size * 0.3;
  if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

export function replayOps(layer, { selectionPath = null } = {}) {
  const canvas = ensureCanvas(layer);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const op of layer.ops || []) {
    if (op.type === 'clear') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      continue;
    }
    if (op.type === 'image') {
      const img = loadImage(op.src);
      if (img) ctx.drawImage(img, op.x || 0, op.y || 0, op.w || img.naturalWidth, op.h || img.naturalHeight);
      continue;
    }
    drawStroke(ctx, op, selectionPath);
  }
  layer.rev = (layer.rev || 0) + 1;
  return canvas;
}

export function hasPendingImages(layer) {
  return (layer.ops || []).some((op) => op.type === 'image' && !loadImage(op.src));
}
