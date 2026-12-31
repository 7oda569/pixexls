// A histogram you can act on: 256 bins per channel plus luma, the share of pixels already sitting on
// the black or white end, and how much a given Levels setting will crush. Drawn from the pixels of the
// active layer (or the whole design when the layer has none), never from what the screen shows.
import { flatten } from './export-engine.js';

export function histogramFromImageData(img, { bins = 256 } = {}) {
  const r = new Uint32Array(bins), g = new Uint32Array(bins), b = new Uint32Array(bins), luma = new Uint32Array(bins);
  const d = img.data;
  let pixels = 0, sum = 0, shadow = 0, highlight = 0;
  const scale = bins / 256;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue; // transparent pixels are not ink, they are absence of ink
    const rr = d[i], gg = d[i + 1], bb = d[i + 2];
    r[Math.min(bins - 1, Math.round(rr * scale))]++;
    g[Math.min(bins - 1, Math.round(gg * scale))]++;
    b[Math.min(bins - 1, Math.round(bb * scale))]++;
    const y = Math.round(0.2126 * rr + 0.7152 * gg + 0.0722 * bb);
    luma[Math.min(bins - 1, Math.round(y * scale))]++;
    pixels++;
    sum += y;
    if (rr === 0 && gg === 0 && bb === 0) shadow++;
    if (rr === 255 && gg === 255 && bb === 255) highlight++;
  }
  return {
    bins, r, g, b, luma, pixels,
    mean: pixels ? sum / pixels : 0,
    clipped: { shadows: pixels ? (shadow / pixels) * 100 : 0, highlights: pixels ? (highlight / pixels) * 100 : 0 },
    // The top of the tallest bin, so a drawing side can scale without guessing.
    peak: Math.max(1, ...luma)
  };
}

// How many pixels a Levels setting throws away. This is the number that matters while dragging:
// moving the black point up crushes everything below it to black, and that is not reversible in print.
export function crushWithLevels(hist, levels) {
  const inBlack = Math.max(0, Math.min(254, Number(levels && levels.inBlack) || 0));
  const inWhite = Math.max(1, Math.min(255, Number(levels && levels.inWhite) || 255));
  const lo = Math.round((inBlack / 255) * (hist.bins - 1));
  const hi = Math.round((inWhite / 255) * (hist.bins - 1));
  let below = 0, above = 0;
  for (let i = 0; i < lo; i++) below += hist.luma[i];
  // Only bins strictly past the white point are crushed. Starting at the white point itself counted
  // pure white as lost at the default setting, which would tell a designer their picture is clipped
  // when it is not.
  for (let i = hi + 1; i < hist.bins; i++) above += hist.luma[i];
  const pct = (n) => (hist.pixels ? Math.round((n / hist.pixels) * 1000) / 10 : 0);
  return { shadows: pct(below), highlights: pct(above) };
}

// The pixels to measure: the active layer's own bitmap when it has one, else the flattened design.
export function sourceForHistogram(store, doc = store && store.doc) {
  const layer = store && store.active;
  if (layer && layer.canvas && typeof layer.canvas.getContext === 'function' && layer.canvas.width > 1) {
    try {
      const ctx = layer.canvas.getContext('2d', { willReadFrequently: true });
      return { kind: 'layer', label: layer.name || layer.type, image: ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height) };
    } catch { /* a tainted or empty canvas falls through to the design */ }
  }
  if (!doc) return null;
  try {
    const scale = Math.min(1, 1200 / Math.max(doc.width, doc.height));
    const canvas = flatten(doc, { scale });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    return { kind: 'doc', label: 'التصميم', image: ctx.getImageData(0, 0, canvas.width, canvas.height) };
  } catch { return null; }
}
