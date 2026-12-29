// Document transforms — resize, rotate 90° and flip the whole canvas.
// Raster layers stay non-destructive: their ops are mapped through the same
// transform, so replaying them rebuilds the rotated/flipped pixels.

function mapper(kind, W, H) {
  if (kind === 'rot-cw') return { pt: (x, y) => ({ x: H - y, y: x }), vec: (x, y) => ({ x: -y, y: x }) };
  if (kind === 'rot-ccw') return { pt: (x, y) => ({ x: y, y: W - x }), vec: (x, y) => ({ x: y, y: -x }) };
  if (kind === 'flip-h') return { pt: (x, y) => ({ x: W - x, y }), vec: (x, y) => ({ x: -x, y }) };
  return { pt: (x, y) => ({ x, y: H - y }), vec: (x, y) => ({ x, y: -y }) };
}

function mapOp(op, m) {
  const next = { ...op };
  if (Array.isArray(op.points)) next.points = op.points.map((p) => m.pt(p.x, p.y));
  if (op.type === 'clone' || op.type === 'heal') {
    const v = m.vec(op.offsetX || 0, op.offsetY || 0);
    next.offsetX = v.x;
    next.offsetY = v.y;
  }
  if (op.type === 'image') {
    const a = m.pt(op.x || 0, op.y || 0);
    const b = m.pt((op.x || 0) + (op.w || 0), (op.y || 0) + (op.h || 0));
    next.x = Math.min(a.x, b.x);
    next.y = Math.min(a.y, b.y);
    next.w = Math.abs(b.x - a.x);
    next.h = Math.abs(b.y - a.y);
  }
  return next;
}

// Applies one transform to every layer. Returns { doc, droppedMasks }.
export function transformDocument(doc, kind) {
  const W = doc.width;
  const H = doc.height;
  const m = mapper(kind, W, H);
  const rotate = kind === 'rot-cw' || kind === 'rot-ccw';
  let droppedMasks = 0;

  for (const layer of doc.layers) {
    const isRaster = layer.type === 'raster';
    if (isRaster) {
      layer.ops = (layer.ops || []).map((op) => mapOp(op, m));
      if (layer.mask && Array.isArray(layer.mask.ops)) {
        layer.mask.ops = layer.mask.ops.map((op) => mapOp(op, m));
        layer.mask.rev = (layer.mask.rev || 0) + 1;
        layer._maskKey = '';
      }
      layer.canvas = null;
      layer.rev = 0;
    } else {
      const cx = layer.x + layer.w / 2;
      const cy = layer.y + layer.h / 2;
      const c = m.pt(cx, cy);
      if (rotate) {
        layer.rotation = ((layer.rotation || 0) + (kind === 'rot-cw' ? 90 : -90) + 360) % 360;
        const w = layer.w;
        layer.w = layer.h;
        layer.h = w;
      }
      if (kind === 'flip-h') layer.scaleX = -(layer.scaleX || 1);
      if (kind === 'flip-v') layer.scaleY = -(layer.scaleY || 1);
      layer.x = Math.round(c.x - layer.w / 2);
      layer.y = Math.round(c.y - layer.h / 2);
      // a layer-sized mask cannot follow a rotated vector layer, so it is dropped
      if (layer.mask && layer.mask.enabled && Array.isArray(layer.mask.ops) && layer.mask.ops.length) {
        layer.mask = null;
        droppedMasks += 1;
      }
    }
    for (const key of ['_adjKey', '_adjCanvas', '_filterKey', '_filteredCanvas', '_maskKey', '_maskCanvas', '_textKey', '_textCanvas', '_shapeKey', '_shapeCanvas', '_pathKey', '_pathCanvas']) {
      layer[key] = undefined;
    }
  }

  if (rotate) {
    doc.width = H;
    doc.height = W;
  }
  return { doc, droppedMasks };
}

// Crop the document to a rectangle: the canvas shrinks to the rectangle and every layer keeps
// its artwork exactly where it was, moved by the rectangle's offset. Ops are layer-local, so only
// the layer's position changes — no pixels are re-encoded.
export function cropDocument(doc, rect) {
  const x = Math.max(0, Math.round(Number(rect && rect.x) || 0));
  const y = Math.max(0, Math.round(Number(rect && rect.y) || 0));
  const w = Math.max(16, Math.round(Number(rect && rect.w) || 0));
  const h = Math.max(16, Math.round(Number(rect && rect.h) || 0));
  const cw = Math.min(w, doc.width - x);
  const ch = Math.min(h, doc.height - y);
  if (cw < 16 || ch < 16) return { doc, changed: false, reason: 'tooSmall' };
  if (x === 0 && y === 0 && cw === doc.width && ch === doc.height) return { doc, changed: false, reason: 'sameRect' };
  for (const layer of doc.layers) {
    layer.x = Math.round(layer.x - x);
    layer.y = Math.round(layer.y - y);
  }
  doc.width = cw;
  doc.height = ch;
  // Guides live in document space too.
  if (Array.isArray(doc.guides)) {
    doc.guides = doc.guides.map((g) => (g.axis === 'v' ? { ...g, at: g.at - x } : { ...g, at: g.at - y }));
  }
  return { doc, changed: true, width: cw, height: ch };
}

// Grow the canvas by a margin on every side, keeping the artwork where it is on screen.
export function expandDocument(doc, margin) {
  const m = Math.round(Number(margin) || 0);
  if (!m) return { doc, changed: false, reason: 'noMargin' };
  if (Math.abs(m) > 2000) return { doc, changed: false, reason: 'tooBig' };
  const nw = doc.width + m * 2;
  const nh = doc.height + m * 2;
  if (nw < 16 || nh < 16 || nw > 6000 || nh > 6000) return { doc, changed: false, reason: 'tooBig' };
  for (const layer of doc.layers) {
    layer.x = Math.round(layer.x + m);
    layer.y = Math.round(layer.y + m);
  }
  if (Array.isArray(doc.guides)) doc.guides = doc.guides.map((g) => (g.axis === 'v' ? { ...g, at: g.at + m } : { ...g, at: g.at + m }));
  doc.width = nw;
  doc.height = nh;
  return { doc, changed: true, width: nw, height: nh };
}

// Resize the canvas; optionally scale every layer's content with it.
export function resizeDocument(doc, width, height, { scaleContent = false } = {}) {
  const nw = Math.max(16, Math.round(width));
  const nh = Math.max(16, Math.round(height));
  const oldW = doc.width;
  const oldH = doc.height;
  if (nw === oldW && nh === oldH) return { doc, changed: false };
  if (scaleContent) {
    // Scaling the content is lossy when the aspect ratio changes, so it is computed from a saved
    // ORIGINAL every time, never from the current (already scaled) state. Scaling from the current
    // state made every round-trip multiply by a different factor — 1080 → 600×1600 → 1080 came back at
    // 67% of the artwork (review, 29 Dec). One base, one factor, both axes from the same number.
    if (!doc.resizeBase) {
      doc.resizeBase = { width: oldW, height: oldH };
      for (const layer of doc.layers) captureBase(layer);
    }
    const baseW = doc.resizeBase.width;
    const baseH = doc.resizeBase.height;
    const s = Math.min(nw / baseW, nh / baseH);
    for (const layer of doc.layers) {
      if (!layer.base) captureBase(layer);
      applyBase(layer, s);
      for (const key of ['_adjKey', '_adjCanvas', '_filterKey', '_filteredCanvas', '_maskKey', '_maskCanvas', '_textKey', '_textCanvas', '_shapeKey', '_shapeCanvas', '_pathKey', '_pathCanvas']) {
        layer[key] = undefined;
      }
    }
    // Back at the original size: the artwork is exactly what it was, so the base is no longer needed.
    if (nw === baseW && nh === baseH) {
      for (const layer of doc.layers) {
        applyBase(layer, 1);
        delete layer.base;
      }
      delete doc.resizeBase;
    }
  } else if (doc.resizeBase) {
    // A plain resize keeps pixels where they are, so whatever base was saved is now the new truth.
    delete doc.resizeBase;
    for (const layer of doc.layers) delete layer.base;
  }
  doc.width = nw;
  doc.height = nh;
  return { doc, changed: true };
}

// The geometry a layer had before any content scaling started.
function captureBase(layer) {
  layer.base = {
    x: layer.x, y: layer.y, w: layer.w, h: layer.h,
    size: layer.size, strokeWidth: layer.strokeWidth,
    ops: layer.type === 'raster' ? JSON.parse(JSON.stringify(layer.ops || [])) : null,
    maskOps: layer.mask && Array.isArray(layer.mask.ops) ? JSON.parse(JSON.stringify(layer.mask.ops)) : null
  };
}

// Put the layer back at the base, scaled by one factor for both axes.
function applyBase(layer, s) {
  const b = layer.base;
  if (!b) return;
  if (layer.type === 'raster') {
    layer.ops = (b.ops || []).map((op) => {
      const next = { ...op };
      if (Array.isArray(op.points)) next.points = op.points.map((p) => ({ x: p.x * s, y: p.y * s }));
      next.size = Math.max(1, (op.size || 1) * s);
      if (op.type === 'clone' || op.type === 'heal') {
        next.offsetX = (op.offsetX || 0) * s;
        next.offsetY = (op.offsetY || 0) * s;
      }
      if (op.type === 'image') {
        next.x = (op.x || 0) * s; next.y = (op.y || 0) * s;
        next.w = (op.w || 0) * s; next.h = (op.h || 0) * s;
      }
      return next;
    });
    layer.x = Math.round(b.x * s);
    layer.y = Math.round(b.y * s);
    layer.w = Math.round(b.w * s);
    layer.h = Math.round(b.h * s);
    layer.canvas = null;
    layer.rev = 0;
    if (b.maskOps) {
      layer.mask = layer.mask || {};
      layer.mask.ops = b.maskOps.map((op) => ({
        ...op,
        size: Math.max(1, (op.size || 1) * s),
        points: (op.points || []).map((p) => ({ x: p.x * s, y: p.y * s }))
      }));
      layer.mask.rev = (layer.mask.rev || 0) + 1;
    }
    return;
  }
  layer.x = Math.round(b.x * s);
  layer.y = Math.round(b.y * s);
  layer.w = Math.max(4, Math.round(b.w * s));
  layer.h = Math.max(4, Math.round(b.h * s));
  if (layer.type === 'text' && b.size != null) layer.size = Math.max(6, b.size * s);
  if ((layer.type === 'shape' || layer.type === 'path') && b.strokeWidth != null) layer.strokeWidth = b.strokeWidth * s;
}
