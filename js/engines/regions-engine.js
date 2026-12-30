// Element detection by measurement, not by a model: colour similarity, connected components and edge
// density. No network, no weights, no key. Everything here is pure functions over an ImageData-like
// object ({ data, width, height }), so the same code runs in the app and in a test.
//
// What it can do: find separate regions of the picture, tell a flat shape from a busy photo, tell a
// text block from a solid block, and find the background (the region that touches the most edges).
// What it cannot do: name the objects ("a cup", "a face") — that needs a model, and this file does
// not pretend otherwise.

export const REGIONS_VERSION = 1;

const at = (img, x, y) => {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
};

const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]);

// Connected components over a quantised copy of the image. Two neighbours join when their colours
// are within `tolerance` (Manhattan, 0–1020). Iterative flood fill: a recursive one blows the stack
// on a 4-megapixel photo.
export function labelRegions(image, { tolerance = 48, minArea = 64, step = 1 } = {}) {
  const { width, height } = image;
  if (!width || !height) return [];
  const total = width * height;
  const seen = new Uint8Array(total);
  const regions = [];
  const queue = new Int32Array(total);
  for (let sy = 0; sy < height; sy += step) {
    for (let sx = 0; sx < width; sx += step) {
      const start = sy * width + sx;
      if (seen[start]) continue;
      const seed = at(image, sx, sy);
      if (seed[3] < 8) { seen[start] = 1; continue; }
      let head = 0, tail = 0;
      queue[tail++] = start;
      seen[start] = 1;
      let minX = sx, maxX = sx, minY = sy, maxY = sy, count = 0, sumR = 0, sumG = 0, sumB = 0;
      while (head < tail) {
        const p = queue[head++];
        const x = p % width, y = (p - x) / width;
        const c = at(image, x, y);
        count++; sumR += c[0]; sumG += c[1]; sumB += c[2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        for (let k = 0; k < 4; k++) {
          const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
          const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const np = ny * width + nx;
          if (seen[np]) continue;
          const nc = at(image, nx, ny);
          if (nc[3] < 8 || dist(nc, seed) > tolerance) continue;
          seen[np] = 1;
          queue[tail++] = np;
        }
      }
      if (count < minArea) continue;
      const w = maxX - minX + 1, h = maxY - minY + 1;
      regions.push({
        id: `r${regions.length}`,
        x: minX, y: minY, w, h,
        area: count,
        fill: Math.round((count / (w * h)) * 1000) / 10,   // how solid the box is, in %
        color: [Math.round(sumR / count), Math.round(sumG / count), Math.round(sumB / count)],
        touchesEdge: minX === 0 || minY === 0 || maxX === width - 1 || maxY === height - 1
      });
    }
  }
  return regions;
}

// Edge density inside a box: how many pixels differ sharply from the one to their right or below.
// A text block or a photo scores high; a flat shape scores near zero. Measured on a sampled grid so
// a big region does not cost a full pass.
export function edgeDensity(image, box, { step = 2, threshold = 40 } = {}) {
  const x1 = Math.min(image.width - 1, box.x + box.w);
  const y1 = Math.min(image.height - 1, box.y + box.h);
  let edges = 0, samples = 0;
  for (let y = box.y; y < y1; y += step) {
    for (let x = box.x; x < x1; x += step) {
      const a = at(image, x, y), b = at(image, x + 1, y), c = at(image, x, y + 1);
      if (dist(a, b) > threshold || dist(a, c) > threshold) edges++;
      samples++;
    }
  }
  return samples ? Math.round((edges / samples) * 1000) / 10 : 0;
}

const hex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');

// A first-pass label from measurements only. It is honest about being a label, not a name.
function classify(region, image, docArea) {
  const density = edgeDensity(image, region);
  const share = (region.w * region.h) / Math.max(1, docArea);
  const aspect = region.w / Math.max(1, region.h);
  // A sheet that fills the frame is the background only while it is calm. A busy picture that fills
  // the frame is a photo, and calling it a background is how the subject gets thrown away.
  if (region.touchesEdge && share > 0.35) return { kind: density > 8 ? 'photo' : 'background', density };
  // Text is dense for its height: lots of edges, short box, wider than tall.
  if (density > 12 && region.h <= 90 && aspect >= 1.5) return { kind: 'text', density };
  if (density > 22) return { kind: 'photo', density };
  if (region.fill > 85) return aspect > 6 || aspect < 0.16 ? { kind: 'line', density } : { kind: 'shape', density };
  return { kind: 'region', density };
}

export function detectElements(image, { tolerance = 48, minArea = 400, maxRegions = 40 } = {}) {
  const started = Date.now();
  const docArea = image.width * image.height;
  const regions = labelRegions(image, { tolerance, minArea })
    .sort((a, b) => b.area - a.area)
    .slice(0, maxRegions);
  const elements = regions.map((r) => {
    const { kind, density } = classify(r, image, docArea);
    return { ...r, kind, density, color: hex(r.color) };
  });
  return {
    version: REGIONS_VERSION,
    width: image.width,
    height: image.height,
    elements,
    background: elements.find((e) => e.kind === 'background') || null,
    counts: elements.reduce((acc, e) => { acc[e.kind] = (acc[e.kind] || 0) + 1; return acc; }, {}),
    tookMs: Date.now() - started
  };
}

// The subject is everything that is not the background: the union box of the other elements, which is
// what "remove the background" and "cut the subject" both start from.
export function subjectBox(report) {
  const rest = (report.elements || []).filter((e) => e.kind !== 'background' && e.area > 0);
  if (!rest.length) return null;
  const x = Math.min(...rest.map((e) => e.x));
  const y = Math.min(...rest.map((e) => e.y));
  const x2 = Math.max(...rest.map((e) => e.x + e.w));
  const y2 = Math.max(...rest.map((e) => e.y + e.h));
  return { x, y, w: x2 - x, h: y2 - y };
}
