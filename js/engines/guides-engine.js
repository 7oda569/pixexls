// Smart guides — snapping to the canvas and to the other layers' edges and centres.
// Pure geometry: given where the drag wants to put the layer, it returns where it should land and
// the guide lines to draw. Nothing here touches the DOM.

import { zoneBands } from './safe-zones.js';

const AXES = ['x', 'y'];

export function layerLines(layer) {
  return {
    x: [layer.x, layer.x + layer.w / 2, layer.x + layer.w],
    y: [layer.y, layer.y + layer.h / 2, layer.y + layer.h]
  };
}

// Every line worth snapping to: canvas edges and centre, plus the visible layers' edges and centres.
export function snapTargets(doc, excludeIds = [], zone = null) {
  const skip = new Set(excludeIds);
  const x = [
    { value: 0, kind: 'canvas' },
    { value: doc.width / 2, kind: 'canvas' },
    { value: doc.width, kind: 'canvas' }
  ];
  const y = [
    { value: 0, kind: 'canvas' },
    { value: doc.height / 2, kind: 'canvas' },
    { value: doc.height, kind: 'canvas' }
  ];
  // Safe-zone band edges snap too: a headline parked on the band edge is exactly what the bands are for.
  if (zone) {
    for (const band of zoneBands(zone, doc)) {
      if (band.y !== undefined) {
        y.push({ value: band.y, kind: 'zone' });
        y.push({ value: band.y + band.h, kind: 'zone' });
      }
      if (band.x !== undefined) {
        x.push({ value: band.x, kind: 'zone' });
        x.push({ value: band.x + band.w, kind: 'zone' });
      }
    }
  }
  // Free guides the person placed themselves snap like any other line, so a guide at 300 means 300.
  for (const g of doc.guides || []) {
    const value = Number(g.pos);
    if (!Number.isFinite(value)) continue;
    (g.axis === 'y' ? y : x).push({ value, kind: 'guide', id: g.id });
  }
  for (const layer of doc.layers || []) {
    if (skip.has(layer.id) || layer.visible === false || layer.groupHidden) continue;
    const lines = layerLines(layer);
    for (const v of lines.x) x.push({ value: v, kind: 'layer', id: layer.id });
    for (const v of lines.y) y.push({ value: v, kind: 'layer', id: layer.id });
  }
  return { x, y };
}

// Best snap for one axis: the moving layer's three lines against every target line.
function snapAxis(movingLines, targets, threshold) {
  let best = null;
  for (const line of movingLines) {
    for (const target of targets) {
      const delta = target.value - line;
      const distance = Math.abs(delta);
      if (distance > threshold) continue;
      if (!best || distance < best.distance) best = { delta, distance, value: target.value, kind: target.kind };
    }
  }
  return best;
}

// Equal gaps: if the box sits between two neighbours on an axis, the position that makes the two gaps
// identical. A poster reads as "arranged" when the gaps match, and matching them by eye on a phone is
// exactly what nobody can do.
function spacingSnap(doc, moving, excludeIds, threshold) {
  const skip = new Set(excludeIds);
  const others = (doc.layers || []).filter((l) => !skip.has(l.id) && l.visible !== false && !l.groupHidden);
  const out = {};
  // x: nearest neighbour to the left and to the right of the box
  let leftX = -Infinity, rightX = Infinity;
  let leftY = -Infinity, rightY = Infinity;
  for (const l of others) {
    const sameRowY = Math.min(l.y + l.h, moving.y + moving.h) - Math.max(l.y, moving.y) > 0;
    if (sameRowY) {
      if (l.x + l.w <= moving.x && l.x + l.w > leftX) leftX = l.x + l.w;
      if (l.x >= moving.x + moving.w && l.x < rightX) rightX = l.x;
    }
    const sameColX = Math.min(l.x + l.w, moving.x + moving.w) - Math.max(l.x, moving.x) > 0;
    if (sameColX) {
      if (l.y + l.h <= moving.y && l.y + l.h > leftY) leftY = l.y + l.h;
      if (l.y >= moving.y + moving.h && l.y < rightY) rightY = l.y;
    }
  }
  if (Number.isFinite(leftX) && Number.isFinite(rightX)) {
    const ideal = leftX + (rightX - leftX - moving.w) / 2;
    if (Math.abs(ideal - moving.x) <= threshold) out.x = { delta: ideal - moving.x, value: ideal + moving.w / 2, kind: 'space' };
  }
  if (Number.isFinite(leftY) && Number.isFinite(rightY)) {
    const ideal = leftY + (rightY - leftY - moving.h) / 2;
    if (Math.abs(ideal - moving.y) <= threshold) out.y = { delta: ideal - moving.y, value: ideal + moving.h / 2, kind: 'space' };
  }
  return out;
}

// The result: where to put the box, and the guides to draw (one per axis that snapped).
export function computeSnap(doc, moving, { excludeIds = [], threshold = 6, zone = null } = {}) {
  const targets = snapTargets(doc, excludeIds, zone);
  const lines = { x: [moving.x, moving.x + moving.w / 2, moving.x + moving.w], y: [moving.y, moving.y + moving.h / 2, moving.y + moving.h] };
  const space = spacingSnap(doc, moving, excludeIds, threshold);
  // An edge or centre match is a stronger intent than equal gaps, so it wins when both are in range.
  const sx = snapAxis(lines.x, targets.x, threshold) || space.x || null;
  const sy = snapAxis(lines.y, targets.y, threshold) || space.y || null;
  const x = sx ? moving.x + sx.delta : moving.x;
  const y = sy ? moving.y + sy.delta : moving.y;
  const guides = [];
  if (sx) guides.push({ axis: 'x', value: sx.value, kind: sx.kind });
  if (sy) guides.push({ axis: 'y', value: sy.value, kind: sy.kind });
  return { x, y, snappedX: !!sx, snappedY: !!sy, guides };
}

// How a guide is drawn: a full-length line on the overlay, thin, in the accent colour.
export function drawGuides(ctx, guides, doc, zoom = 1) {
  if (!guides || !guides.length) return;
  ctx.save();
  ctx.strokeStyle = '#ff4d8d';
  ctx.lineWidth = 1 / zoom;
  ctx.setLineDash([]);
  for (const g of guides) {
    ctx.beginPath();
    if (g.axis === 'x') {
      ctx.moveTo(Math.round(g.value) + 0.5, 0);
      ctx.lineTo(Math.round(g.value) + 0.5, doc.height);
    } else {
      ctx.moveTo(0, Math.round(g.value) + 0.5);
      ctx.lineTo(doc.width, Math.round(g.value) + 0.5);
    }
    ctx.stroke();
  }
  ctx.restore();
}
