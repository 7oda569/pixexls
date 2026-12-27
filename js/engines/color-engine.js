// Color Engine — real pixel adjustments: brightness/contrast, saturation/hue, Levels, Curves.
// Results are cached per layer revision so dragging a slider stays responsive (req. 105/106/110).
import { makeCanvas } from './canvas-factory.js';

export function isIdentity(a) {
  if (!a) return true;
  return !a.brightness && !a.contrast && !a.saturation && !a.hue && !a.levels &&
    !(Array.isArray(a.curves) && a.curves.length > 1);
}

function buildBCLUT(brightness, contrast) {
  const lut = new Uint8ClampedArray(256);
  const b = (brightness / 100) * 255;
  const c = (contrast / 100) * 255;
  const factor = (259 * (c + 255)) / (255 * (259 - c));
  for (let i = 0; i < 256; i += 1) {
    let v = i + b;
    v = factor * (v - 128) + 128;
    lut[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return lut;
}

function buildSaturationHueMatrix(saturation, hue) {
  const s = 1 + saturation / 100;
  const sat = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s
  ];
  if (!hue) return sat;
  const rad = (hue * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Hue rotation matrix (same construction browsers use for the hue-rotate filter).
  const hueM = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072
  ];
  const out = new Array(9);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = hueM[r * 3] * sat[c] + hueM[r * 3 + 1] * sat[3 + c] + hueM[r * 3 + 2] * sat[6 + c];
    }
  }
  return out;
}

// Monotone cubic interpolation through the curve control points, sampled into a LUT.
export function buildCurveLUT(points) {
  const lut = new Uint8ClampedArray(256);
  const pts = [...points].sort((a, b) => a.x - b.x);
  if (pts.length < 2) {
    for (let i = 0; i < 256; i += 1) lut[i] = i;
    return lut;
  }
  const n = pts.length;
  const slopes = new Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    slopes[i] = (pts[i + 1].y - pts[i].y) / Math.max(1e-6, pts[i + 1].x - pts[i].x);
  }
  const tangents = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    tangents[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  }
  for (let x = 0; x < 256; x += 1) {
    if (x <= pts[0].x) { lut[x] = Math.round(pts[0].y); continue; }
    if (x >= pts[n - 1].x) { lut[x] = Math.round(pts[n - 1].y); continue; }
    let seg = 0;
    while (seg < n - 2 && x > pts[seg + 1].x) seg += 1;
    const x0 = pts[seg].x, x1 = pts[seg + 1].x;
    const y0 = pts[seg].y, y1 = pts[seg + 1].y;
    const t = (x - x0) / Math.max(1e-6, x1 - x0);
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const dx = x1 - x0;
    const v = h00 * y0 + h10 * dx * tangents[seg] + h01 * y1 + h11 * dx * tangents[seg + 1];
    lut[x] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return lut;
}

function buildLevelsCurveLUT(adjust) {
  const lut = new Uint8ClampedArray(256);
  const lv = adjust.levels;
  const curve = Array.isArray(adjust.curves) && adjust.curves.length > 1 ? buildCurveLUT(adjust.curves) : null;
  for (let i = 0; i < 256; i += 1) {
    let v = i;
    if (lv) {
      const span = Math.max(1, lv.inWhite - lv.inBlack);
      v = Math.pow(Math.max(0, Math.min(1, (v - lv.inBlack) / span)), 1 / Math.max(0.05, lv.gamma));
      v = lv.outBlack + v * (lv.outWhite - lv.outBlack);
    }
    if (curve) v = curve[Math.max(0, Math.min(255, Math.round(v)))];
    lut[i] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return lut;
}

export function applyAdjust(srcCanvas, adjust) {
  if (!srcCanvas || isIdentity(adjust)) return srcCanvas;
  const w = srcCanvas.width, h = srcCanvas.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(srcCanvas, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const bc = buildBCLUT(adjust.brightness || 0, adjust.contrast || 0);
  const lc = buildLevelsCurveLUT(adjust);
  const hasMatrix = !!(adjust.saturation || adjust.hue);
  const m = hasMatrix ? buildSaturationHueMatrix(adjust.saturation || 0, adjust.hue || 0) : null;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = bc[d[i]], g = bc[d[i + 1]], b = bc[d[i + 2]];
    if (m) {
      const nr = m[0] * r + m[1] * g + m[2] * b;
      const ng = m[3] * r + m[4] * g + m[5] * b;
      const nb = m[6] * r + m[7] * g + m[8] * b;
      r = nr; g = ng; b = nb;
    }
    d[i] = lc[Math.max(0, Math.min(255, r | 0))];
    d[i + 1] = lc[Math.max(0, Math.min(255, g | 0))];
    d[i + 2] = lc[Math.max(0, Math.min(255, b | 0))];
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function adjustKey(adjust) {
  if (isIdentity(adjust)) return 'none';
  return JSON.stringify(adjust);
}

// Cached per layer: repaint only when the ops revision or the adjustment changes.
export function adjustedCanvas(layer, rawCanvas) {
  const contentKey = layer._textKey || layer._shapeKey || '';
  const key = `${layer.rev || 0}|${contentKey}|${adjustKey(layer.adjust)}|${gradientTintKey(layer.gradientTint)}`;
  if (layer._adjKey === key && layer._adjCanvas) return layer._adjCanvas;
  const out = applyAdjust(rawCanvas, layer.adjust);
  layer._adjKey = key;
  layer._adjCanvas = out === rawCanvas ? null : out;
  return out;
}

// Gradient tint for raster layers: paint the gradient only where the layer has pixels.
export function gradientTintKey(tint) {
  if (!tint || !tint.from || !tint.to) return 'none';
  return JSON.stringify([tint.type, tint.angle, tint.from, tint.to, tint.strength]);
}

export function gradientTinted(layer, canvas) {
  const tint = layer.gradientTint;
  if (!tint || !tint.from || !tint.to || !canvas) return canvas;
  const w = canvas.width, h = canvas.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  let style;
  if (tint.type === 'radial') {
    style = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2);
  } else {
    const a = ((tint.angle || 0) * Math.PI) / 180;
    const len = Math.abs(w * Math.cos(a)) / 2 + Math.abs(h * Math.sin(a)) / 2;
    style = ctx.createLinearGradient(w / 2 - Math.cos(a) * len, h / 2 - Math.sin(a) * len,
      w / 2 + Math.cos(a) * len, h / 2 + Math.sin(a) * len);
  }
  style.addColorStop(0, tint.from);
  style.addColorStop(1, tint.to);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = Math.max(0, Math.min(1, (tint.strength ?? 100) / 100));
  ctx.fillStyle = style;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return out;
}
