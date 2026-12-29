// Exact pixel morphology for selections — grow/shrink by a distance, measured in pixels.
//
// The old approach moved every polygon vertex along its outward bisector. That is right for a
// convex shape and wrong for a concave one: at a reflex corner the moved edges cross each other and
// the shape loses area it should keep. Here the selection is rasterised, an exact Euclidean
// distance transform is taken (Felzenszwalb & Huttenlocher, O(n) per row/column), the mask is
// thresholded at the distance, and the pixel boundary is chained back into closed contours.
//
// For an outward offset of a simple polygon the Steiner formula holds exactly:
//   area(offset) = area + perimeter * d + π * d²
// which is what the unit test checks, on a square and on a concave L.

const INF = 1e20;

// 1-D squared distance transform of f (lower envelope of parabolas).
function dt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q += 1) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

// Squared Euclidean distance from every pixel to the nearest pixel where seed is true.
export function distanceTo(mask, w, h, seedValue) {
  const out = new Float64Array(w * h);
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  // columns
  for (let x = 0; x < w; x += 1) {
    for (let y = 0; y < h; y += 1) f[y] = mask[y * w + x] === seedValue ? 0 : INF;
    dt1d(f, h, d, v, z);
    for (let y = 0; y < h; y += 1) out[y * w + x] = d[y];
  }
  // rows
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) f[x] = out[y * w + x];
    dt1d(f, w, d, v, z);
    for (let x = 0; x < w; x += 1) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

// d > 0 grows the mask, d < 0 shrinks it. Distances are in pixels, exact for the raster grid.
export function morphMask(mask, w, h, d) {
  const out = new Uint8Array(w * h);
  const dist = d > 0
    ? distanceTo(mask, w, h, 1)      // distance to the nearest filled pixel
    : distanceTo(mask, w, h, 0);     // distance to the nearest empty pixel
  const r = Math.abs(d);
  for (let i = 0; i < w * h; i += 1) {
    out[i] = d > 0
      ? (dist[i] <= r ? 1 : 0)
      : (mask[i] === 1 && dist[i] > r ? 1 : 0);
  }
  return out;
}

// Chain the pixel boundary of a binary mask into closed loops (rectilinear, one point per pixel
// corner). Holes come out as their own loops with the opposite winding.
export function traceContours(mask, w, h) {
  const edges = new Map(); // "x,y" of the segment start -> [x2, y2]
  const key = (x, y) => `${x},${y}`;
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edges.set(key(x, y), [x + 1, y]);
      if (!inside(x + 1, y)) edges.set(key(x + 1, y), [x + 1, y + 1]);
      if (!inside(x, y + 1)) edges.set(key(x + 1, y + 1), [x, y + 1]);
      if (!inside(x - 1, y)) edges.set(key(x, y + 1), [x, y]);
    }
  }
  const loops = [];
  while (edges.size) {
    const startKey = edges.keys().next().value;
    const [sx, sy] = startKey.split(',').map(Number);
    const loop = [[sx, sy]];
    let current = startKey;
    let guard = 0;
    while (edges.has(current) && guard < w * h * 4 + 16) {
      guard += 1;
      const [nx, ny] = edges.get(current);
      edges.delete(current);
      loop.push([nx, ny]);
      current = key(nx, ny);
      if (current === startKey) break;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops.map(simplify);
}

// Drop the middle point of every straight run: a rectangle comes back as 4 points, not 400.
function simplify(loop) {
  const out = [];
  for (let i = 0; i < loop.length - 1; i += 1) {
    const a = loop[(i - 1 + loop.length - 1) % (loop.length - 1)];
    const b = loop[i];
    const c = loop[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross !== 0) out.push(b);
  }
  return out.length >= 3 ? out : loop;
}

export function maskFromPath(path, x0, y0, w, h) {
  const canvas = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.translate(-x0, -y0);
  ctx.fill(path);
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) mask[i] = data[i * 4 + 3] > 127 ? 1 : 0;
  return mask;
}

// Returns { path, bounds, contours } for the morphed selection, in document coordinates.
export function morphPath(path, bounds, d) {
  const pad = Math.ceil(Math.abs(d)) + 2;
  const x0 = Math.floor(bounds.x - pad);
  const y0 = Math.floor(bounds.y - pad);
  const w = Math.ceil(bounds.w + pad * 2) + 1;
  const h = Math.ceil(bounds.h + pad * 2) + 1;
  const mask = maskFromPath(path, x0, y0, w, h);
  const grown = morphMask(mask, w, h, d);
  const contours = traceContours(grown, w, h);
  if (!contours.length) return null;
  const out = new Path2D();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const loop of contours) {
    out.moveTo(x0 + loop[0][0], y0 + loop[0][1]);
    for (let i = 1; i < loop.length; i += 1) out.lineTo(x0 + loop[i][0], y0 + loop[i][1]);
    out.closePath();
    for (const [px, py] of loop) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
  }
  return {
    path: out,
    contours: contours.length,
    bounds: { x: x0 + minX, y: y0 + minY, w: maxX - minX, h: maxY - minY }
  };
}
