// Filter Engine — real pixel filters applied to any layer (blur, sharpen, glow, grain, vignette).
// Non-destructive: the parameters live on the layer and the result is cached per revision.
import { makeCanvas } from './canvas-factory.js';

export const FILTER_KEYS = ['blur', 'sharpen', 'glow', 'noise', 'vignette', 'motion', 'gradMap', 'denoise', 'clarity', 'chroma', 'disp'];

export function defaultFilters() {
  return { blur: 0, sharpen: 0, glow: 0, noise: 0, vignette: 0, motion: 0, motionAngle: 0, gradMap: 0, gradFrom: '#1b1b3a', gradTo: '#e8b464', denoise: 0, clarity: 0, chroma: 0, disp: 0 };
}

export function isIdentityFilters(f) {
  return !f || FILTER_KEYS.every((k) => !f[k]);
}

function supportsFilter(ctx) { return 'filter' in ctx; }

function blurCanvas(src, radius) {
  const out = makeCanvas(src.width, src.height);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (supportsFilter(ctx)) {
    ctx.filter = `blur(${radius}px)`;
    ctx.drawImage(src, 0, 0);
    ctx.filter = 'none';
  } else {
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

function sharpen(src, amount) {
  const w = src.width, h = src.height;
  const soft = blurCanvas(src, 1.6);
  const a = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
  const b = soft.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
  const da = a.data, db = b.data;
  for (let i = 0; i < da.length; i += 4) {
    if (da[i + 3] === 0) continue;
    for (let c = 0; c < 3; c += 1) {
      const v = da[i + c] + amount * (da[i + c] - db[i + c]);
      da[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  const out = makeCanvas(w, h);
  out.getContext('2d').putImageData(a, 0, 0);
  return out;
}

function glow(src, amount) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const halo = blurCanvas(src, Math.max(4, Math.round(Math.max(w, h) / 90)));
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, amount);
  ctx.drawImage(halo, 0, 0);
  ctx.restore();
  return out;
}

// Chromatic aberration: red and blue are sampled a few pixels apart from green, like a lens that
// does not bring every colour to the same point. Done pixel by pixel so it behaves the same on a
// photo, a shape or white text on transparency (the composite approach left text untouched).
function chromatic(src, px) {
  const w = src.width, h = src.height;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  const data = sctx.getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const shift = Math.max(1, Math.round(px));
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = (row + x) * 4;
      const xr = Math.min(w - 1, x + shift);
      const xb = Math.max(0, x - shift);
      d[i] = data[(row + xr) * 4];
      d[i + 1] = data[i + 1];
      d[i + 2] = data[(row + xb) * 4 + 2];
      d[i + 3] = data[i + 3];
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}


// Displacement: a wave that pushes every pixel sideways, like heat haze or a ripple on glass. Done
// pixel by pixel with nearest sampling, so white text on transparency stays text (it moves, it does
// not smear into a blur) and a shape keeps a hard edge.
function displaced(src, amp, period) {
  const w = src.width, h = src.height;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  const data = sctx.getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const a = Math.max(1, amp);
  const per = Math.max(16, period);
  const twoPi = Math.PI * 2;
  const dxRow = new Float32Array(h);
  for (let y = 0; y < h; y++) dxRow[y] = Math.sin((twoPi * y) / per) * a;
  const dyCol = new Float32Array(w);
  for (let x = 0; x < w; x++) dyCol[x] = Math.sin((twoPi * x) / per) * a;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, Math.round(x + dxRow[y])));
      const sy = Math.min(h - 1, Math.max(0, Math.round(y + dyCol[x])));
      const si = (sy * w + sx) * 4;
      const i = (row + x) * 4;
      d[i] = data[si];
      d[i + 1] = data[si + 1];
      d[i + 2] = data[si + 2];
      d[i + 3] = data[si + 3];
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function grain(src, amount) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let seed = 987654321; // deterministic: the same layer always renders the same grain
  const amp = amount * 70;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = ((seed >>> 16) % 256) / 255 - 0.5;
    const delta = n * 2 * amp;
    for (let c = 0; c < 3; c += 1) {
      const v = d[i + c] + delta;
      d[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function vignette(src, amount) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, amount)})`);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return out;
}

function motionBlur(src, amount, angleDeg) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const steps = Math.max(3, Math.min(24, Math.round(amount / 3) + 3));
  const dist = Math.max(1, amount);
  const rad = (angleDeg * Math.PI) / 180;
  ctx.globalAlpha = 1 / steps;
  for (let i = 0; i < steps; i += 1) {
    const t = (i / (steps - 1) - 0.5) * dist;
    ctx.drawImage(src, Math.cos(rad) * t, Math.sin(rad) * t);
  }
  ctx.globalAlpha = 1;
  return out;
}

function hexToRgb(hex) {
  const v = /^#([0-9a-f]{6})$/i.test(hex) ? hex.slice(1) : '000000';
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function gradientMap(src, amount, fromHex, toHex) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const from = hexToRgb(fromHex), to = hexToRgb(toHex);
  const k = Math.min(1, Math.max(0, amount / 100));
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    for (let c = 0; c < 3; c += 1) {
      const mapped = from[c] + (to[c] - from[c]) * lum;
      d[i + c] = d[i + c] * (1 - k) + mapped * k;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// 3x3 median on each colour channel — kills speckle without smearing edges.
function denoise(src, strength) {
  const w = src.width, h = src.height;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const copy = new Uint8ClampedArray(d);
  const passes = strength > 66 ? 2 : 1;
  const win = [];
  for (let pass = 0; pass < passes; pass += 1) {
    const srcData = pass === 0 ? copy : d.slice();
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const o = (y * w + x) * 4;
        if (srcData[o + 3] === 0) continue;
        for (let c = 0; c < 3; c += 1) {
          win.length = 0;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) { win.push(srcData[o + c]); continue; }
              win.push(srcData[(ny * w + nx) * 4 + c]);
            }
          }
          win.sort((a, b) => a - b);
          d[o + c] = win[4];
        }
      }
    }
  }
  const out = makeCanvas(w, h);
  out.getContext('2d').putImageData(img, 0, 0);
  return out;
}

// Local contrast (clarity): unsharp mask with a wide radius.
function clarity(src, amount) {
  const w = src.width, h = src.height;
  const soft = blurCanvas(src, Math.max(3, Math.round(Math.max(w, h) / 220)));
  const a = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
  const b = soft.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
  const da = a.data, db = b.data;
  const k = (amount / 100) * 1.2;
  for (let i = 0; i < da.length; i += 4) {
    if (da[i + 3] === 0) continue;
    for (let c = 0; c < 3; c += 1) {
      const v = da[i + c] + k * (da[i + c] - db[i + c]);
      da[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  const out = makeCanvas(w, h);
  out.getContext('2d').putImageData(a, 0, 0);
  return out;
}

export function applyFilters(srcCanvas, filters) {
  if (!srcCanvas || isIdentityFilters(filters)) return srcCanvas;
  let canvas = srcCanvas;
  if (filters.blur > 0) canvas = blurCanvas(canvas, Math.max(0.5, filters.blur / 2));
  if (filters.sharpen > 0) canvas = sharpen(canvas, filters.sharpen / 100);
  if (filters.glow > 0) canvas = glow(canvas, filters.glow / 100);
  if (filters.noise > 0) canvas = grain(canvas, filters.noise / 100);
  if (filters.vignette > 0) canvas = vignette(canvas, filters.vignette / 100);
  if (filters.denoise > 0) canvas = denoise(canvas, filters.denoise);
  if (filters.clarity > 0) canvas = clarity(canvas, filters.clarity);
  if (filters.motion > 0) canvas = motionBlur(canvas, filters.motion / 2, filters.motionAngle || 0);
  // Scaled to the layer, not a fixed pixel count: 12px on a 300px thumbnail is a smear, and on a
  // 2000px photo it is invisible.
  if (filters.chroma > 0) canvas = chromatic(canvas, Math.max(1, Math.round((filters.chroma / 100) * Math.max(8, Math.max(canvas.width, canvas.height) * 0.03))));
  // Same scaling rule as chroma: the wave is proportional to the layer, so it reads the same on a
  // thumbnail and on a full-size photo.
  if (filters.disp > 0) {
    const side = Math.min(canvas.width, canvas.height);
    canvas = displaced(canvas, Math.max(1, Math.round((filters.disp / 100) * Math.max(3, side * 0.05))), Math.max(24, Math.round(side / 2)));
  }
  if (filters.gradMap > 0) canvas = gradientMap(canvas, filters.gradMap, filters.gradFrom || '#1b1b3a', filters.gradTo || '#e8b464');
  return canvas;
}

export function filterKey(filters) {
  return isIdentityFilters(filters) ? 'none' : JSON.stringify(filters);
}

export function filteredCanvas(layer, baseCanvas) {
  const contentKey = layer._textKey || layer._shapeKey || '';
  const key = `${layer.rev || 0}|${contentKey}|${filterKey(layer.filters)}`;
  if (layer._filterKey === key && layer._filteredCanvas) return layer._filteredCanvas;
  const out = applyFilters(baseCanvas, layer.filters);
  layer._filterKey = key;
  layer._filteredCanvas = out === baseCanvas ? null : out;
  return out;
}
