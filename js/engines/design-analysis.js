// Design analysis — pure functions over pixels and layer geometry. No DOM, no network, no model:
// everything here is measured, and every number says how sure it is. The panel renders this; the
// tests call it directly in Node, which is why nothing in this file touches window/document.

export const ANALYSIS_VERSION = 1;

// ---------- colour ----------
export function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

export function rgbToHsl(r, g, b) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === R) h = ((G - B) / d + (G < B ? 6 : 0)) / 6;
    else if (max === G) h = ((B - R) / d + 2) / 6;
    else h = ((R - G) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

// CMYK from RGB is a naive conversion (no colour profile) — labelled as an estimate everywhere.
export function rgbToCmyk(r, g, b) {
  const R = r / 255, G = g / 255, B = b / 255;
  const k = 1 - Math.max(R, G, B);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const f = (v) => Math.round(((1 - v - k) / (1 - k)) * 100);
  return { c: f(R), m: f(G), y: f(B), k: Math.round(k * 100) };
}

export function luminance(r, g, b) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a, b) {
  const la = luminance(a[0], a[1], a[2]);
  const lb = luminance(b[0], b[1], b[2]);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

// Bucket the pixels, then merge buckets that are close in colour. Cheap and stable — no k-means
// randomness, so the same image always gives the same palette.
export function colorStats(image, { sample = 48, tolerance = 60, maxColors = 6, minShare = 0.015 } = {}) {
  const { data, width, height } = image;
  if (!data || !width || !height) return { colors: [], transparentShare: 1, background: null };
  const stepX = Math.max(1, Math.floor(width / sample));
  const stepY = Math.max(1, Math.floor(height / sample));
  const buckets = new Map();
  let seen = 0, transparent = 0;
  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      seen += 1;
      if (a < 16) { transparent += 1; continue; }
      const key = `${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`;
      const hit = buckets.get(key);
      if (hit) { hit.n += 1; hit.r += data[i]; hit.g += data[i + 1]; hit.b += data[i + 2]; }
      else buckets.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
    }
  }
  const list = [...buckets.values()].map((b) => ({
    n: b.n, rgb: [Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)]
  })).sort((a, b) => b.n - a.n);

  const merged = [];
  for (const item of list) {
    const near = merged.find((m) => Math.abs(m.rgb[0] - item.rgb[0]) + Math.abs(m.rgb[1] - item.rgb[1]) + Math.abs(m.rgb[2] - item.rgb[2]) <= tolerance);
    if (near) {
      const total = near.n + item.n;
      near.rgb = [
        Math.round((near.rgb[0] * near.n + item.rgb[0] * item.n) / total),
        Math.round((near.rgb[1] * near.n + item.rgb[1] * item.n) / total),
        Math.round((near.rgb[2] * near.n + item.rgb[2] * item.n) / total)
      ];
      near.n = total;
    } else merged.push({ ...item });
  }

  const opaque = Math.max(1, seen - transparent);
  // Anti-aliasing leaves a tail of near-duplicate greys; a colour under 1.5% of the picture is
  // noise for a palette, so it is dropped instead of crowding the list.
  const meaningful = merged.filter((c) => c.n / opaque >= minShare);
  const colors = (meaningful.length ? meaningful : merged).slice(0, maxColors).map((c) => ({
    hex: rgbToHex(...c.rgb),
    rgb: c.rgb,
    hsl: rgbToHsl(...c.rgb),
    cmyk: rgbToCmyk(...c.rgb),
    share: Math.round((c.n / opaque) * 1000) / 1000
  }));
  const background = colors[0] || null;
  const maxContrast = colors.length > 1 ? Math.max(...colors.map((c) => contrastRatio(c.rgb, background.rgb))) : 1;
  const minContrast = colors.length > 1 ? Math.min(...colors.slice(1).map((c) => contrastRatio(c.rgb, background.rgb))) : 1;
  return {
    colors,
    primary: colors[0] || null,
    secondary: colors[1] || null,
    accent: colors[2] || null,
    transparentShare: Math.round((transparent / Math.max(1, seen)) * 1000) / 1000,
    background,
    contrast: { max: maxContrast, min: minContrast },
    // Said plainly: a palette with no strong contrast is a choice, not a bug.
    lowContrast: colors.length > 1 && minContrast < 2
  };
}

// ---------- busy / empty map ----------
// A cell counts as busy when the picture has something there: opaque ink on a transparent canvas,
// or a colour that differs from the page background. Edge density catches faint content that is
// close to the background colour.
export function busyMap(image, { cell = 8, bgTolerance = 24 } = {}) {
  const { data, width, height } = image;
  const cols = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  const grid = new Uint8Array(cols * rows);
  if (!data) return { grid, cols, rows, cell, empty: cols * rows };
  // background = the most common colour of the opaque pixels
  const stats = colorStats(image, { sample: 32, maxColors: 1 });
  const bg = stats.background ? stats.background.rgb : [255, 255, 255];
  let empty = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let busy = 0, total = 0;
      for (let y = cy * cell; y < Math.min(height, (cy + 1) * cell); y += 2) {
        for (let x = cx * cell; x < Math.min(width, (cx + 1) * cell); x += 2) {
          const i = (y * width + x) * 4;
          total += 1;
          if (data[i + 3] < 16) continue;
          const diff = Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
          if (diff > bgTolerance) busy += 1;
        }
      }
      const on = total > 0 && busy / total >= 0.08;
      grid[cy * cols + cx] = on ? 1 : 0;
      if (!on) empty += 1;
    }
  }
  return { grid, cols, rows, cell, empty, background: bg };
}

// ---------- negative space ----------
export function negativeSpace(map, { minArea = 0.004, maxRegions = 12 } = {}) {
  const { grid, cols, rows, cell } = map;
  const seen = new Uint8Array(grid.length);
  const regions = [];
  const totalArea = cols * rows;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] || seen[i]) continue;
    const queue = [i];
    seen[i] = 1;
    let minX = cols, minY = rows, maxX = 0, maxY = 0, count = 0;
    while (queue.length) {
      const at = queue.pop();
      const x = at % cols, y = Math.floor(at / cols);
      count += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      const push = (nx, ny) => {
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return;
        const n = ny * cols + nx;
        if (grid[n] || seen[n]) return;
        seen[n] = 1;
        queue.push(n);
      };
      push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    }
    const share = count / totalArea;
    if (share < minArea) continue;
    const w = (maxX - minX + 1) * cell, h = (maxY - minY + 1) * cell;
    const fill = count / ((maxX - minX + 1) * (maxY - minY + 1));
    regions.push({
      id: `gap-${regions.length + 1}`,
      x: minX * cell, y: minY * cell, w, h,
      area: count * cell * cell,
      share: Math.round(share * 1000) / 1000,
      fill: Math.round(fill * 100) / 100,
      shape: fill > 0.85 ? 'rect' : fill > 0.5 ? 'blocky' : 'irregular',
      // A big clean region is a confident reading; a ragged one is a guess.
      confidence: Math.round(Math.min(1, share * 4) * Math.min(1, fill + 0.2) * 100) / 100
    });
  }
  regions.sort((a, b) => b.area - a.area);
  const kept = regions.slice(0, maxRegions);
  return { regions: kept, coverage: Math.round(kept.reduce((s, r) => s + r.share, 0) * 1000) / 1000, total: regions.length };
}

// ---------- geometry ----------
const boxOf = (layer) => ({
  id: layer.id, name: layer.name, type: layer.type,
  x: Math.round(layer.x), y: Math.round(layer.y),
  w: Math.round(layer.w || 0), h: Math.round(layer.h || 0)
});

export function geometry(doc, { tolerance = 2, backgroundCover = 0.9 } = {}) {
  const all = (doc.layers || []).filter((l) => l.visible !== false && l.w > 0 && l.h > 0);
  const canvasArea = Math.max(1, doc.width * doc.height);
  // A layer that covers the whole canvas is the background, not an element. Counting it would make
  // every margin read 0 and every alignment meaningless, so it is reported separately.
  const isBackground = (l) => (l.w * l.h) / canvasArea >= backgroundCover;
  const background = all.filter(isBackground);
  const layers = all.filter((l) => !isBackground(l));
  const boxes = layers.map(boxOf);
  const W = doc.width, H = doc.height;

  const groups = (pick) => {
    const out = [];
    for (const b of boxes) {
      const v = pick(b);
      const hit = out.find((g) => Math.abs(g.value - v) <= tolerance);
      if (hit) { hit.ids.push(b.id); hit.value = Math.round((hit.value + v) / 2); }
      else out.push({ value: v, ids: [b.id] });
    }
    return out.filter((g) => g.ids.length > 1).map((g) => ({ at: Math.round(g.value), layers: g.ids }));
  };

  const margins = boxes.length ? {
    left: Math.min(...boxes.map((b) => b.x)),
    top: Math.min(...boxes.map((b) => b.y)),
    right: Math.min(...boxes.map((b) => W - (b.x + b.w))),
    bottom: Math.min(...boxes.map((b) => H - (b.y + b.h)))
  } : { left: W, top: H, right: W, bottom: H };

  const balance = (() => {
    if (!boxes.length) return { horizontal: 0, vertical: 0, centreX: 0.5, centreY: 0.5 };
    let sx = 0, sy = 0, sw = 0;
    for (const b of boxes) {
      const w = b.w * b.h;
      sx += (b.x + b.w / 2) * w;
      sy += (b.y + b.h / 2) * w;
      sw += w;
    }
    const cx = sx / sw / W, cy = sy / sw / H;
    // +1 = everything leans right/bottom, -1 = left/top, 0 = centred
    return { horizontal: Math.round((cx - 0.5) * 200) / 100, vertical: Math.round((cy - 0.5) * 200) / 100, centreX: Math.round(cx * 100) / 100, centreY: Math.round(cy * 100) / 100 };
  })();

  const near = (v, target, tol) => Math.abs(v - target) <= tol;
  const thirds = { left: W / 3, right: (2 * W) / 3, top: H / 3, bottom: (2 * H) / 3 };
  const golden = { left: W * 0.382, right: W * 0.618, top: H * 0.382, bottom: H * 0.618 };
  const anchors = boxes.map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }));
  const onThirds = anchors.filter((a) => (near(a.x, thirds.left, 6) || near(a.x, thirds.right, 6)) && (near(a.y, thirds.top, 6) || near(a.y, thirds.bottom, 6))).length;
  const onGolden = anchors.filter((a) => (near(a.x, golden.left, 6) || near(a.x, golden.right, 6)) && (near(a.y, golden.top, 6) || near(a.y, golden.bottom, 6))).length;

  const gaps = (() => {
    const xs = [...boxes].sort((a, b) => a.x - b.x);
    const out = [];
    for (let i = 1; i < xs.length; i++) {
      const gap = xs[i].x - (xs[i - 1].x + xs[i - 1].w);
      if (gap > 0) out.push({ between: [xs[i - 1].id, xs[i].id], gap });
    }
    return out;
  })();

  return {
    size: { width: W, height: H, ratio: Math.round((W / H) * 100) / 100, orientation: W > H ? 'landscape' : W < H ? 'portrait' : 'square' },
    boxes,
    // Everything below measures the content layers only.
    backgroundLayers: background.map((l) => l.id),
    contentLayers: boxes.length,
    // Counts describe the whole document; the measurements below describe the content layers.
    counts: {
      layers: all.length,
      texts: all.filter((l) => l.type === 'text').length,
      shapes: all.filter((l) => l.type === 'shape').length,
      images: all.filter((l) => l.type === 'raster').length,
      paths: all.filter((l) => l.type === 'path').length
    },
    alignments: {
      left: groups((b) => b.x),
      right: groups((b) => b.x + b.w),
      centreX: groups((b) => b.x + b.w / 2),
      top: groups((b) => b.y),
      bottom: groups((b) => b.y + b.h),
      middleY: groups((b) => b.y + b.h / 2)
    },
    margins,
    balance,
    grid: { thirdsHits: onThirds, goldenHits: onGolden, thirds, golden },
    gaps
  };
}

// ---------- one call for the panel ----------
export function analyzeDesign({ doc, image, cell = 8, minArea = 0.004 } = {}) {
  const started = Date.now();
  const colors = image ? colorStats(image) : null;
  const map = image ? busyMap(image, { cell }) : null;
  const gaps = map ? negativeSpace(map, { minArea }) : null;
  const geo = doc ? geometry(doc) : null;
  const lighting = image ? lightingAnalysis(image) : null;
  return {
    version: ANALYSIS_VERSION,
    tookMs: Date.now() - started,
    colors,
    lighting,
    negative: gaps,
    geometry: geo,
    // Stated in the result so a caller can never present a partial reading as a full one.
    partial: !image || !doc
  };
}

// Lighting and mood (req. 3): what the picture actually does with light, measured — mean luminance,
// how wide the range is, how much sits in shadow or highlight, and whether the palette leans warm or
// cool. Numbers first, verdict second, so a "mood" line is never an opinion with nothing behind it.
export function lightingAnalysis(image, { step = 4 } = {}) {
  if (!image || !image.data || !image.width) return null;
  const { data, width, height } = image;
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  let shadow = 0;
  let highlight = 0;
  let satSum = 0;
  let warm = 0;
  let cool = 0;
  let minL = 255;
  let maxL = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a < 16) continue; // transparent pixels are not part of the picture
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      n += 1;
      sum += l;
      sumSq += l * l;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
      if (l < 64) shadow += 1;
      if (l > 192) highlight += 1;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      satSum += max === 0 ? 0 : (max - min) / max;
      // Warm vs cool by hue family, weighted by how saturated the pixel is: a grey pixel says nothing.
      if (max - min > 12) {
        let h;
        if (max === r) h = ((g - b) / (max - min)) * 60;
        else if (max === g) h = (2 + (b - r) / (max - min)) * 60;
        else h = (4 + (r - g) / (max - min)) * 60;
        if (h < 0) h += 360;
        if (h < 70 || h >= 320) warm += 1;
        else if (h >= 160 && h < 280) cool += 1;
      }
    }
  }
  if (!n) return null;
  const mean = sum / n;
  const variance = Math.max(0, sumSq / n - mean * mean);
  const spread = Math.sqrt(variance);
  const share = (v) => Math.round((v / n) * 1000) / 10;
  // The verdict follows the numbers, in that order. A picture with no shadow and no highlight at all is
  // flat, whatever its average: #808080 read "balanced" while 100% of it was mid tone (review, 29 Dec).
  const extremes = (shadow + highlight) / n;
  const verdict = mean < 60 ? 'dark'
    : mean > 205 ? 'bright'
      : spread > 70 || extremes > 0.35 ? 'harsh'
        : extremes < 0.05 || spread < 12 ? 'flat'
          : 'balanced';
  const pct = (v) => Math.round((v / n) * 100);
  return {
    mean: Math.round(mean),
    // `deviation` is the standard deviation of luminance; `range` is the real max-min. Calling the
    // standard deviation "range" was wrong and a reviewer caught it with their own arithmetic.
    deviation: Math.round(spread),
    range: Math.round(maxL - minL),
    shadow: share(shadow),
    highlight: share(highlight),
    mid: Math.round((100 - share(shadow) - share(highlight)) * 10) / 10,
    saturation: Math.round((satSum / n) * 100),
    // Warm, cool and neutral are shares of ALL pixels, so a pure-white design reads neutral, not warm.
    warm: pct(warm),
    cool: pct(cool),
    neutral: Math.max(0, 100 - pct(warm) - pct(cool)),
    verdict,
    sampled: n
  };
}
