// Perspective Engine — straighten a photo shot at an angle.
// The four corner points you drag map to a rectangle; the inverse homography
// samples the source for every output pixel (bilinear, no server).
import { makeCanvas } from './canvas-factory.js';

// Solve an 8x8 linear system with Gaussian elimination.
function solve(matrix, rhs) {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col] / a[col][col];
      if (!factor) continue;
      for (let k = col; k <= n; k += 1) a[row][k] -= factor * a[col][k];
    }
  }
  return a.map((row, i) => row[n] / row[i]);
}

// Homography mapping dst rectangle corners -> src quad corners.
export function homographyFromRectToQuad(quad, width, height) {
  const dst = [
    { x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }
  ];
  const matrix = [];
  const rhs = [];
  for (let i = 0; i < 4; i += 1) {
    const { x: X, y: Y } = dst[i];
    const { x: u, y: v } = quad[i];
    matrix.push([X, Y, 1, 0, 0, 0, -X * u, -Y * u]);
    rhs.push(u);
    matrix.push([0, 0, 0, X, Y, 1, -X * v, -Y * v]);
    rhs.push(v);
  }
  const h = solve(matrix, rhs);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function project(h, x, y) {
  const denom = h[6] * x + h[7] * y + h[8];
  return {
    x: (h[0] * x + h[1] * y + h[2]) / denom,
    y: (h[3] * x + h[4] * y + h[5]) / denom
  };
}

function sampleBilinear(data, width, height, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = x0 + 1, y1 = y0 + 1;
  const inside = (px, py) => px >= 0 && py >= 0 && px < width && py < height;
  if (!inside(x0, y0) && !inside(x1, y0) && !inside(x0, y1) && !inside(x1, y1)) {
    return [0, 0, 0, 0];
  }
  const fx = x - x0, fy = y - y0;
  const at = (px, py) => {
    if (!inside(px, py)) return [0, 0, 0, 0];
    const o = (py * width + px) * 4;
    return [data[o], data[o + 1], data[o + 2], data[o + 3]];
  };
  const c00 = at(x0, y0), c10 = at(x1, y0), c01 = at(x0, y1), c11 = at(x1, y1);
  const out = [0, 0, 0, 0];
  for (let c = 0; c < 4; c += 1) {
    const top = c00[c] * (1 - fx) + c10[c] * fx;
    const bottom = c01[c] * (1 - fx) + c11[c] * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

// quad: four points in source-image pixels, order: top-left, top-right, bottom-right, bottom-left.
export function warpPerspective(srcCanvas, quad, outWidth = null, outHeight = null) {
  const width = outWidth || Math.round(Math.max(
    Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y),
    Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y)
  ));
  const height = outHeight || Math.round(Math.max(
    Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y),
    Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y)
  ));
  const safeW = Math.max(16, Math.min(4000, width));
  const safeH = Math.max(16, Math.min(4000, height));
  const h = homographyFromRectToQuad(quad, safeW, safeH);
  if (!h) return null;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const srcData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data;
  const out = makeCanvas(safeW, safeH);
  const outCtx = out.getContext('2d');
  const img = outCtx.createImageData(safeW, safeH);
  const d = img.data;
  for (let y = 0; y < safeH; y += 1) {
    for (let x = 0; x < safeW; x += 1) {
      const p = project(h, x, y);
      const px = sampleBilinear(srcData, srcCanvas.width, srcCanvas.height, p.x, p.y);
      const o = (y * safeW + x) * 4;
      d[o] = px[0]; d[o + 1] = px[1]; d[o + 2] = px[2]; d[o + 3] = px[3];
    }
  }
  outCtx.putImageData(img, 0, 0);
  return { canvas: out, width: safeW, height: safeH };
}

export function defaultQuad(layer, inset = 0.12) {
  const dx = layer.w * inset, dy = layer.h * inset;
  return [
    { x: layer.x + dx, y: layer.y + dy },
    { x: layer.x + layer.w - dx, y: layer.y + dy },
    { x: layer.x + layer.w - dx, y: layer.y + layer.h - dy },
    { x: layer.x + dx, y: layer.y + layer.h - dy }
  ];
}
