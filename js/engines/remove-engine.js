// Removing an element — measured, not modelled. Take the region the elements panel found, build a mask
// of the pixels that belong to it, and fill them from the pixels around them (diffusion inpainting:
// repeatedly average each hole pixel from its known neighbours). No model, no network, no key.
//
// It is honest about what it can do: a flat or softly shaded background comes out clean; a busy
// textured background gets a smooth patch where the object was. The stats say which happened.

export const REMOVE_VERSION = 1;

const idx = (x, y, w) => (y * w + x) * 4;
const at = (data, x, y, w) => {
  const i = idx(x, y, w);
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
};

// The mask of an element: every pixel inside its box whose colour is close to the element's average
// colour. Anti-aliased edges are covered by growing the mask two pixels afterwards.
// A region's colour arrives either as [r,g,b] or as the hex string the panel shows. Both must work:
// reading a hex string as an array indexed the characters, produced NaN, and masked nothing.
function rgbOf(color) {
  if (Array.isArray(color)) return color;
  const m = /^#?([0-9a-f]{6})$/i.exec(String(color || ''));
  if (!m) return [0, 0, 0];
  const h = m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function maskForRegion(image, region, { tolerance = 90, grow = 2 } = {}) {
  const target = rgbOf(region.color);
  const { width, height, data } = image;
  const mask = new Uint8Array(width * height);
  const x1 = Math.min(width, region.x + region.w);
  const y1 = Math.min(height, region.y + region.h);
  let count = 0;
  for (let y = Math.max(0, region.y); y < y1; y++) {
    for (let x = Math.max(0, region.x); x < x1; x++) {
      const c = at(data, x, y, width);
      if (c[3] < 8) { mask[y * width + x] = 1; count++; continue; }
      const d = Math.abs(c[0] - target[0]) + Math.abs(c[1] - target[1]) + Math.abs(c[2] - target[2]);
      if (d <= tolerance) { mask[y * width + x] = 1; count++; }
    }
  }
  // Grow the mask so the soft edge of a shape goes too, otherwise a halo of the old colour is left.
  for (let pass = 0; pass < grow; pass++) {
    const copy = mask.slice();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (copy[y * width + x]) continue;
        if ((x > 0 && copy[y * width + x - 1]) || (x < width - 1 && copy[y * width + x + 1]) ||
            (y > 0 && copy[(y - 1) * width + x]) || (y < height - 1 && copy[(y + 1) * width + x])) {
          mask[y * width + x] = 1;
        }
      }
    }
  }
  return { mask, count };
}

// Diffusion fill: each pass replaces every masked pixel with the average of its known neighbours.
// A pixel becomes known as soon as it has been filled, so the hole fills inwards from its rim.
export function inpaint(image, mask, { passes = 60, maxPixels = 400000 } = {}) {
  const { width, height } = image;
  const data = new Uint8ClampedArray(image.data);
  let known = new Uint8Array(width * height);
  let remaining = 0;
  for (let i = 0; i < mask.length; i++) { known[i] = mask[i] ? 0 : 1; if (!known[i]) remaining++; }
  if (!remaining) return { data, remaining: 0, passes: 0 };
  if (remaining > maxPixels) return { data, remaining, passes: 0, tooBig: true };
  let pass = 0;
  for (; pass < passes && remaining > 0; pass++) {
    const next = known.slice();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        if (known[p]) continue;
        let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const np = ny * width + nx;
            if (!known[np]) continue;
            const i = np * 4;
            r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; n++;
          }
        }
        if (!n) continue;
        const i = p * 4;
        data[i] = r / n; data[i + 1] = g / n; data[i + 2] = b / n; data[i + 3] = a / n;
        next[p] = 1;
        remaining--;
      }
    }
    known = next;
  }
  return { data, remaining, passes: pass };
}

// The whole job: find the region's pixels, fill them, and report what the fill looks like next to
// what was around it — that number is the honest answer to "did the removal work?".
export function removeRegion(image, region, opts = {}) {
  const started = Date.now();
  const { mask, count } = maskForRegion(image, region, opts);
  const { data, remaining, passes } = inpaint(image, mask, opts);
  const { width } = image;
  // Compare the filled area with the ring just outside it: a clean fill is close in colour.
  let insideSum = [0, 0, 0], insideN = 0;
  let ringSum = [0, 0, 0], ringN = 0;
  for (let y = Math.max(0, region.y - 4); y < Math.min(image.height, region.y + region.h + 4); y++) {
    for (let x = Math.max(0, region.x - 4); x < Math.min(width, region.x + region.w + 4); x++) {
      const p = y * width + x;
      const i = p * 4;
      if (mask[p]) { insideSum[0] += data[i]; insideSum[1] += data[i + 1]; insideSum[2] += data[i + 2]; insideN++; }
      else { ringSum[0] += data[i]; ringSum[1] += data[i + 1]; ringSum[2] += data[i + 2]; ringN++; }
    }
  }
  const diff = (insideN && ringN)
    ? Math.round((Math.abs(insideSum[0] / insideN - ringSum[0] / ringN) +
                  Math.abs(insideSum[1] / insideN - ringSum[1] / ringN) +
                  Math.abs(insideSum[2] / insideN - ringSum[2] / ringN)) * 10) / 10
    : null;
  return {
    version: REMOVE_VERSION,
    data,
    width: image.width,
    height: image.height,
    removed: count,
    remaining,
    passes,
    fillVsRing: diff,
    tookMs: Date.now() - started
  };
}
