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
    const sx = nw / oldW;
    const sy = nh / oldH;
    const s = Math.min(sx, sy);
    for (const layer of doc.layers) {
      if (layer.type === 'raster') {
        layer.ops = (layer.ops || []).map((op) => {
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
        layer.w = Math.round(layer.w * s);
        layer.h = Math.round(layer.h * s);
        layer.canvas = null;
        layer.rev = 0;
        if (layer.mask && Array.isArray(layer.mask.ops)) {
          layer.mask.ops = layer.mask.ops.map((op) => ({
            ...op,
            size: Math.max(1, (op.size || 1) * s),
            points: (op.points || []).map((p) => ({ x: p.x * s, y: p.y * s }))
          }));
          layer.mask.rev = (layer.mask.rev || 0) + 1;
        }
      } else {
        layer.x = Math.round(layer.x * s);
        layer.y = Math.round(layer.y * s);
        layer.w = Math.max(4, Math.round(layer.w * s));
        layer.h = Math.max(4, Math.round(layer.h * s));
        if (layer.type === 'text') layer.size = Math.max(6, (layer.size || 12) * s);
        if (layer.type === 'shape' || layer.type === 'path') layer.strokeWidth = (layer.strokeWidth || 0) * s;
      }
      for (const key of ['_adjKey', '_adjCanvas', '_filterKey', '_filteredCanvas', '_maskKey', '_maskCanvas', '_textKey', '_textCanvas', '_shapeKey', '_shapeCanvas', '_pathKey', '_pathCanvas']) {
        layer[key] = undefined;
      }
    }
  }
  doc.width = nw;
  doc.height = nh;
  return { doc, changed: true };
}
