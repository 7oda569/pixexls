// Text on a path — letters that follow a curve instead of sitting on a straight line.
// The path is flattened into a polyline with a tangent at every point, then words are placed along
// it: one word per placement keeps Arabic joins intact (per-glyph placement would cut them).
import { makeCanvas } from './canvas-factory.js';

// Flatten the same beziers the path renderer draws, so the text sits exactly on the visible line.
export function samplePath(nodes, { closed = false, steps = 24 } = {}) {
  const pts = [];
  if (!nodes || nodes.length < 2) return pts;
  const push = (x, y) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.01) pts.push({ x, y });
  };
  push(nodes[0].x, nodes[0].y);
  const segs = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segs; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const c1 = { x: a.x + (a.outX || 0), y: a.y + (a.outY || 0) };
    const c2 = { x: b.x + (b.inX || 0), y: b.y + (b.inY || 0) };
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const mt = 1 - t;
      const x = mt * mt * mt * a.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * b.x;
      const y = mt * mt * mt * a.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * b.y;
      push(x, y);
    }
  }
  // Distance and tangent for every point.
  let total = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const prev = pts[i - 1];
    const next = pts[i + 1];
    if (prev) total += Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y);
    pts[i].dist = total;
    if (next && prev) pts[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    else if (next) pts[i].angle = Math.atan2(next.y - pts[i].y, next.x - pts[i].x);
    else if (prev) pts[i].angle = Math.atan2(pts[i].y - prev.y, pts[i].x - prev.x);
    else pts[i].angle = 0;
  }
  return pts;
}

export function pathLength(samples) {
  return samples.length ? samples[samples.length - 1].dist : 0;
}

// Where a point at distance d sits on the flattened path.
export function pointAt(samples, d) {
  if (!samples.length) return null;
  if (d <= 0) return { ...samples[0], dist: 0 };
  const last = samples[samples.length - 1];
  if (d >= last.dist) return { ...last, dist: last.dist };
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i].dist >= d) {
      const a = samples[i - 1];
      const b = samples[i];
      const span = b.dist - a.dist || 1;
      const t = (d - a.dist) / span;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: a.angle + (b.angle - a.angle) * t,
        dist: d
      };
    }
  }
  return { ...last, dist: last.dist };
}

// Place each word along the path. Words, not letters: Arabic keeps its joins.
export function layoutWordsAlongPath(text, samples, measure, { offset = 0, gap = 0 } = {}) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const placed = [];
  let cursor = Math.max(0, offset);
  for (const word of words) {
    const width = measure(word);
    const at = pointAt(samples, cursor + width / 2);
    if (!at) break;
    placed.push({ word, x: at.x, y: at.y, angle: at.angle, width, start: cursor });
    cursor += width + measure(' ') + gap;
    if (cursor > pathLength(samples)) break;
  }
  return { words: placed, used: cursor, overflow: cursor > pathLength(samples) };
}

// Draw the words onto a canvas the size of the layer, rotated to the curve.
export function renderTextOnPath(layer, { width, height } = {}) {
  const spec = layer.textPath || {};
  const samples = samplePath(spec.nodes || [], { closed: !!spec.closed });
  const canvas = makeCanvas(Math.max(1, Math.round(width || layer.w || 1)), Math.max(1, Math.round(height || layer.h || 1)));
  const ctx = canvas.getContext('2d');
  if (!samples.length) return canvas;
  const font = `${layer.font || 'Cairo'}`;
  ctx.font = `${layer.size || 48}px ${font}`;
  ctx.fillStyle = layer.color || '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const measure = (t) => ctx.measureText(t).width;
  const out = layoutWordsAlongPath(layer.text, samples, measure, { offset: Number(spec.offset) || 0 });
  for (const w of out.words) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.angle);
    ctx.fillText(w.word, 0, 0);
    ctx.restore();
  }
  return canvas;
}
