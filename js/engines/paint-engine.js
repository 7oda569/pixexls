// Paint Engine — raster layers are a replayable list of ops (non-destructive, req. 287).
// Replaying ops rebuilds any layer bitmap, which is what makes undo cheap and safe.
import { ensureCanvas, makeCanvas, cloneCanvas } from './canvas-factory.js';
import { STAMPED_HEADS, stampStroke, stampSegment } from './brush-heads.js';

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
  if (STAMPED_HEADS.has(op.head)) {
    // A real brush head (flat / bristle / spray / charcoal) paints a tip, not a line (req. 101).
    if (selectionPath) ctx.clip(selectionPath, 'evenodd');
    ctx.globalCompositeOperation = op.type === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
    stampStroke(ctx, op, pts, 0);
    ctx.restore();
    return;
  }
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
  if (STAMPED_HEADS.has(op.head)) {
    if (selectionPath) ctx.clip(selectionPath, 'evenodd');
    ctx.globalCompositeOperation = op.type === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
    stampSegment(ctx, op, from, to, 0);
    ctx.restore();
    return;
  }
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

// ---------- clone stamp / spot healing ----------
// One soft dab that copies pixels from an offset source (clone stamp).
function cloneDab(ctx, op, snap, x, y) {
  const r = Math.max(1, op.size / 2);
  const sx = x + (op.offsetX || 0);
  const sy = y + (op.offsetY || 0);
  // copy from a slightly larger box than the dab so the soft edge never samples
  // the empty margin of the temp canvas (that margin is what leaves a ring)
  const padPx = 2;
  const box = Math.ceil(r * 2) + padPx * 2;
  const tmp = makeCanvas(box, box);
  const tctx = tmp.getContext('2d');
  tctx.drawImage(snap, sx - r - padPx, sy - r - padPx, box, box, 0, 0, box, box);
  const hard = Math.max(0, Math.min(1, op.hardness ?? 0.7));
  if (hard < 0.995) {
    tctx.globalCompositeOperation = 'destination-in';
    const cx = box / 2;
    const g = tctx.createRadialGradient(cx, cx, r * hard, cx, cx, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    tctx.fillStyle = g;
    tctx.fillRect(0, 0, box, box);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
  ctx.drawImage(tmp, x - r - padPx, y - r - padPx);
  ctx.restore();
}

// One soft dab filled with the average of the ring around it (spot healing).
function healDab(ctx, op, snap, x, y) {
  const r = Math.max(2, op.size / 2);
  const outer = r * 1.6;
  const sctx = snap.getContext('2d');
  const bx = Math.max(0, Math.floor(x - outer));
  const by = Math.max(0, Math.floor(y - outer));
  const bw = Math.min(snap.width - bx, Math.ceil(outer * 2));
  const bh = Math.min(snap.height - by, Math.ceil(outer * 2));
  if (bw <= 0 || bh <= 0) return;
  let data;
  try { data = sctx.getImageData(bx, by, bw, bh).data; } catch { return; }
  let rr = 0, gg = 0, bb = 0, aa = 0, n = 0;
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const px = Math.round(x + Math.cos(a) * r * 1.25) - bx;
    const py = Math.round(y + Math.sin(a) * r * 1.25) - by;
    if (px < 0 || py < 0 || px >= bw || py >= bh) continue;
    const o = (py * bw + px) * 4;
    const alpha = data[o + 3] / 255;
    rr += data[o] * alpha; gg += data[o + 1] * alpha; bb += data[o + 2] * alpha;
    aa += alpha; n += 1;
  }
  if (!n || aa < 0.5) return;
  const col = `rgb(${Math.round(rr / aa)}, ${Math.round(gg / aa)}, ${Math.round(bb / aa)})`;
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(0.7, col);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Draw every dab of a clone/heal stroke; `snap` is the layer as it looked when the stroke started.
export function drawDab(ctx, op, snap, x, y) {
  if (op.type === 'clone') cloneDab(ctx, op, snap, x, y);
  else if (op.type === 'heal') healDab(ctx, op, snap, x, y);
}

export function drawDabStroke(ctx, op, snap) {
  const pts = op.points || [];
  const step = Math.max(1, op.size * 0.22);
  for (let i = 0; i < pts.length; i += 1) {
    if (i === 0) { drawDab(ctx, op, snap, pts[0].x, pts[0].y); continue; }
    const a = pts[i - 1], b = pts[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let k = 1; k <= steps; k += 1) {
      drawDab(ctx, op, snap, a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps);
    }
  }
}

export function snapshotCanvas(canvas) {
  return cloneCanvas(canvas);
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
    if (op.type === 'clone' || op.type === 'heal') {
      // the source is the layer as it looked when this stroke started
      drawDabStroke(ctx, op, cloneCanvas(canvas));
      continue;
    }
    if (op.type === 'erase-region') {
      const pts = op.points || [];
      if (pts.length >= 3) {
        const region = new Path2D();
        if (op.inverted && op.canvasW) region.rect(0, 0, op.canvasW, op.canvasH);
        region.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) region.lineTo(pts[i].x, pts[i].y);
        region.closePath();
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
        ctx.fill(region, op.inverted ? 'evenodd' : 'nonzero');
        ctx.restore();
      }
      continue;
    }
    if (op.type === 'fill-region') {
      const pts = op.points || [];
      if (pts.length >= 3) {
        const region = new Path2D();
        if (op.inverted && op.canvasW) region.rect(0, 0, op.canvasW, op.canvasH);
        region.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) region.lineTo(pts[i].x, pts[i].y);
        region.closePath();
        const tmp = makeCanvas(canvas.width, canvas.height);
        const tctx = tmp.getContext('2d');
        tctx.fillStyle = op.color || '#ffffff';
        tctx.fill(region, op.inverted ? 'evenodd' : 'nonzero');
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.max(0, Math.min(1, op.opacity ?? 1));
        const feather = Number(op.feather) || 0;
        if (feather > 0 && 'filter' in ctx) ctx.filter = `blur(${feather}px)`;
        ctx.drawImage(tmp, 0, 0);
        ctx.restore();
      }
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
