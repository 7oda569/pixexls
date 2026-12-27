// Mask Engine — every layer can own a mask canvas; white keeps, black hides.
// The mask is built from replayable ops so undo, saving and re-opening stay exact.
import { makeCanvas, ensureCanvas } from './canvas-factory.js';

export function defaultMask() {
  return { enabled: true, invert: false, ops: [], rev: 0 };
}

export function ensureMask(layer) {
  if (!layer.mask) layer.mask = defaultMask();
  if (!Array.isArray(layer.mask.ops)) layer.mask.ops = [];
  return layer.mask;
}

export function hasMask(layer) {
  return !!(layer.mask && layer.mask.enabled && layer.mask.ops.length);
}

function drawMaskStroke(ctx, op) {
  const pts = op.points || [];
  if (!pts.length) return;
  ctx.save();
  ctx.globalCompositeOperation = op.color === 'hide' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, op.size || 30);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const blur = (1 - (op.hardness ?? 0.8)) * (op.size || 30) * 0.3;
  if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(0.5, (op.size || 30) / 2), 0, Math.PI * 2);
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

const imageCache = new Map();
let imageLoads = 0;
let notifier = null;

// The app registers a repaint callback so a mask image that finishes decoding
// after the first render still shows up without a manual refresh.
export function setMaskNotifier(fn) { notifier = fn; }

function getImage(src) {
  if (!src) return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => { imageLoads += 1; if (notifier) notifier(); };
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function renderMask(layer) {
  const mask = ensureMask(layer);
  if (layer._maskLive && layer._maskCanvas) return layer._maskCanvas;
  const w = layer.w, h = layer.h;
  const key = `${mask.rev}|${mask.ops.length}|${mask.invert}|${w}x${h}|${imageLoads}`;
  if (layer._maskKey === key && layer._maskCanvas) return layer._maskCanvas;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  for (const op of mask.ops) {
    if (op.type === 'brush') drawMaskStroke(ctx, op);
    else if (op.type === 'image') {
      const img = getImage(op.src);
      if (!img) continue;
      if (op.mode === 'hide') {
        const tmp = makeCanvas(w, h);
        tmp.getContext('2d').drawImage(img, 0, 0, w, h);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(tmp, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(img, 0, 0, w, h);
      }
    } else if (op.type === 'reset') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
  }
  if (mask.invert) {
    const inv = makeCanvas(w, h);
    const ictx = inv.getContext('2d');
    ictx.fillStyle = '#ffffff';
    ictx.fillRect(0, 0, w, h);
    ictx.globalCompositeOperation = 'destination-out';
    ictx.drawImage(canvas, 0, 0);
    layer._maskKey = key;
    layer._maskCanvas = inv;
    return inv;
  }
  layer._maskKey = key;
  layer._maskCanvas = canvas;
  return canvas;
}

export function maskedCanvas(layer, baseCanvas) {
  if (!hasMask(layer)) return baseCanvas;
  const mask = renderMask(layer);
  const out = makeCanvas(baseCanvas.width, baseCanvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(baseCanvas, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0, out.width, out.height);
  return out;
}

export function maskThumbnail(layer, size = 40) {
  const mask = renderMask(layer);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, size, size);
  const r = Math.min(size / mask.width, size / mask.height);
  ctx.drawImage(mask, (size - mask.width * r) / 2, (size - mask.height * r) / 2, mask.width * r, mask.height * r);
  return c.toDataURL('image/png');
}
