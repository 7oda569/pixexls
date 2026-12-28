// Path Boolean — union / subtract / intersect on closed vector shapes and paths.
// Geometry only: curves are flattened to polygons, clipped against each other, and the kept
// edges are chained back into closed contours. Everything happens in document space.
//
// Limits, written down instead of hidden: shapes that only *touch* (a shared edge or a tangent
// point, no real crossing) produce no crossing points, so the result can come back empty — the
// panel says so instead of drawing something wrong. Self-intersecting paths are not handled.

const EPS = 0.01;

function rectContour(w, h) {
  return [[0, 0], [w, 0], [w, h], [0, h]];
}

function ellipseContour(w, h, steps = 72) {
  const out = [];
  const rx = w / 2, ry = h / 2;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    out.push([rx + Math.cos(a) * rx, ry + Math.sin(a) * ry]);
  }
  return out;
}

// Bezier through the node handles, sampled the same way the path renders, so the boolean result
// covers the shape the user actually sees.
function nodesContour(layer) {
  const nodes = layer.nodes || [];
  if (nodes.length < 3) return null;
  const pts = [];
  const seg = 14;
  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    for (let s = 0; s < seg; s += 1) {
      const t = s / seg;
      const mt = 1 - t;
      const p0 = [a.x, a.y];
      const p1 = [a.x + a.outX, a.y + a.outY];
      const p2 = [b.x + b.inX, b.y + b.inY];
      const p3 = [b.x, b.y];
      const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
      const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
      pts.push([x, y]);
    }
  }
  return pts;
}

// Every closed contour of a layer, in document coordinates.
export function layerContours(layer) {
  if (!layer) return [];
  const out = [];
  const push = (c) => {
    if (c && c.length > 2) out.push(c.map(([x, y]) => [layer.x + x, layer.y + y]));
  };
  if (layer.type === 'path') {
    push(nodesContour(layer));
    for (const extra of layer.subPaths || []) {
      if (extra && extra.length > 2) push(extra.map((p) => (Array.isArray(p) ? p : [p.x, p.y])));
    }
    return out;
  }
  if (layer.type === 'shape') {
    if (layer.shape === 'ellipse') push(ellipseContour(layer.w, layer.h));
    else if (layer.shape === 'line') return [];
    else push(rectContour(layer.w, layer.h));
    return out;
  }
  if (layer.type === 'text') {
    push(rectContour(layer.w, layer.h));
    return out;
  }
  return out;
}

export function contoursBounds(contours) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const [x, y] of c) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// Non-zero winding test against every contour of one operand (holes behave like holes).
export function pointInContours(pt, contours) {
  let winding = 0;
  for (const c of contours) {
    for (let i = 0; i < c.length; i += 1) {
      const a = c[i];
      const b = c[(i + 1) % c.length];
      if (a[1] <= pt[1]) {
        if (b[1] > pt[1] && cross(a, b, pt) > 0) winding += 1;
      } else if (b[1] <= pt[1] && cross(a, b, pt) < 0) winding -= 1;
    }
  }
  return winding !== 0;
}

function cross(a, b, p) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]);
}

// Where two segments cross, as parameters along each one.
function segmentHit(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return { t, u };
}

function splitEdges(contours, other) {
  const otherEdges = [];
  for (const c of other) for (let i = 0; i < c.length; i += 1) otherEdges.push([c[i], c[(i + 1) % c.length]]);
  const out = [];
  for (const c of contours) {
    for (let i = 0; i < c.length; i += 1) {
      const a = c[i];
      const b = c[(i + 1) % c.length];
      const cuts = [];
      for (const [p3, p4] of otherEdges) {
        const hit = segmentHit(a, b, p3, p4);
        if (hit) cuts.push(hit.t);
      }
      cuts.sort((x, y) => x - y);
      let prev = 0;
      const ts = [...cuts, 1];
      for (const t of ts) {
        if (t - prev > 1e-9) {
          const s = [a[0] + (b[0] - a[0]) * prev, a[1] + (b[1] - a[1]) * prev];
          const e = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          if (Math.hypot(e[0] - s[0], e[1] - s[1]) > EPS) out.push([s, e]);
        }
        prev = t;
      }
    }
  }
  return out;
}

function reverse(edge) {
  return [edge[1], edge[0]];
}

// Chain loose segments into closed loops; anything that cannot close is dropped.
function chainLoops(edges) {
  const key = (p) => `${Math.round(p[0] / 0.05)}:${Math.round(p[1] / 0.05)}`;
  const map = new Map();
  edges.forEach((e, i) => {
    for (const p of e) {
      const k = key(p);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
  });
  const used = new Array(edges.length).fill(false);
  const loops = [];
  for (let i = 0; i < edges.length; i += 1) {
    if (used[i]) continue;
    const loop = [edges[i][0]];
    let current = edges[i];
    used[i] = true;
    let guard = 0;
    while (guard < edges.length + 4) {
      guard += 1;
      loop.push(current[1]);
      const k = key(current[1]);
      const nextIdx = (map.get(k) || []).find((j) => !used[j]);
      if (nextIdx === undefined) break;
      used[nextIdx] = true;
      current = edges[nextIdx];
      if (key(current[1]) === key(loop[0])) { loop.push(current[1]); break; }
    }
    if (loop.length > 3 && key(loop[loop.length - 1]) === key(loop[0])) {
      loop.pop();
      loops.push(loop);
    }
  }
  return loops;
}

function dedupe(loop) {
  const out = [];
  for (const p of loop) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > EPS) out.push(p);
  }
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= EPS) out.pop();
  return out;
}

// The boolean itself. op: 'union' | 'subtract' (A minus B) | 'intersect'.
export function booleanContours(aContours, bContours, op = 'union') {
  const A = aContours.filter((c) => c.length > 2);
  const B = bContours.filter((c) => c.length > 2);
  if (!A.length) return op === 'intersect' ? [] : B.map(dedupe);
  if (!B.length) return op === 'intersect' ? [] : A.map(dedupe);
  const aParts = splitEdges(A, B);
  const bParts = splitEdges(B, A);
  const inside = (pt, contours) => pointInContours(pt, contours);
  const kept = [];
  for (const e of aParts) {
    const mid = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    const inB = inside(mid, B);
    if (op === 'union' && !inB) kept.push(e);
    else if (op === 'intersect' && inB) kept.push(e);
    else if (op === 'subtract' && !inB) kept.push(e);
  }
  for (const e of bParts) {
    const mid = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    const inA = inside(mid, A);
    if (op === 'union' && !inA) kept.push(e);
    else if (op === 'intersect' && inA) kept.push(e);
    else if (op === 'subtract' && inA) kept.push(reverse(e));
  }
  const loops = chainLoops(kept).map(dedupe).filter((l) => l.length > 2);
  return loops;
}

export function polygonArea(loop) {
  let s = 0;
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

// The layer that carries a boolean result: a real path layer, its nodes in layer space.
export function booleanLayer(layerA, layerB, op = 'union', opts = {}) {
  const loops = booleanContours(layerContours(layerA), layerContours(layerB), op);
  if (!loops.length) return null;
  const box = contoursBounds(loops);
  const toNodes = (loop) => loop.map(([x, y]) => ({ x: x - box.x, y: y - box.y, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false }));
  const [first, ...rest] = loops.sort((l, b) => polygonArea(b) - polygonArea(l));
  const layer = {
    type: 'path',
    name: opts.name || (op === 'subtract' ? 'طرح مسارات' : op === 'intersect' ? 'تقاطع مسارات' : 'اتحاد مسارات'),
    x: box.x,
    y: box.y,
    w: Math.max(1, Math.round(box.w)),
    h: Math.max(1, Math.round(box.h)),
    nodes: toNodes(first),
    subPaths: rest.map(toNodes),
    closed: true,
    fill: layerA.fill || layerB.fill || '#888888',
    fillEnabled: true,
    stroke: layerA.stroke || '#000000',
    strokeWidth: 0,
    opacity: 1,
    blend: 'normal',
    visible: true,
    rotation: 0,
    scaleX: 1,
    scaleY: 1
  };
  return layer;
}

export const BOOLEAN_OPS = ['union', 'subtract', 'intersect'];
