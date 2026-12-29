// Colour and lighting analysis (req. 3) — what colours a design actually uses, how much of it is
// shadow or highlight, whether it runs warm or cool, how far apart its colours are, and whether the
// hues form a relationship a person would recognise. Every number here is measured from the pixels,
// not guessed from the palette the layer names suggest.

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function rgbToHsl(r, g, b) {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
  else if (max === gg) h = ((bb - rr) / d + 2) * 60;
  else h = ((rr - gg) / d + 4) * 60;
  return { h, s, l };
}

function luminance(r, g, b) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

// Bands are a perceptual question ("does this read as shadow or as mid grey?"), so they use the
// sRGB-weighted luma on the 0..1 scale a person sees. The linearised luminance above stays for
// contrast ratios, where WCAG defines it — using it for bands classified mid grey as shadow.
function luma(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function contrast(a, b) {
  const la = luminance(a.r, a.g, a.b);
  const lb = luminance(b.r, b.g, b.b);
  const light = Math.max(la, lb), dark = Math.min(la, lb);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

const hex = (c) => `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

// Median cut: split the box with the widest channel until there are `size` boxes, then average each.
function medianCut(pixels, size) {
  let boxes = [pixels];
  while (boxes.length < size) {
    let target = null;
    let widest = -1;
    let channel = 'r';
    for (const box of boxes) {
      if (box.length < 2) continue;
      for (const ch of ['r', 'g', 'b']) {
        const values = box.map((p) => p[ch]);
        const spread = Math.max(...values) - Math.min(...values);
        if (spread > widest) { widest = spread; target = box; channel = ch; }
      }
    }
    if (!target || widest <= 0) break;
    target.sort((a, b) => a[channel] - b[channel]);
    const mid = Math.floor(target.length / 2);
    boxes = boxes.filter((b) => b !== target).concat([target.slice(0, mid), target.slice(mid)]);
  }
  return boxes.filter((b) => b.length).map((box) => {
    const sum = box.reduce((acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }), { r: 0, g: 0, b: 0 });
    return { r: sum.r / box.length, g: sum.g / box.length, b: sum.b / box.length, count: box.length };
  });
}

// The whole analysis, from a canvas. Sampling is a grid, so a 4000px picture costs the same as a
// 400px one and the percentages stay comparable.
export function analyseImage(canvas, { maxSamples = 24000, paletteSize = 6 } = {}) {
  if (!canvas || !canvas.getContext) return { ok: false, reason: 'noCanvas' };
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!width || !height) return { ok: false, reason: 'empty' };
  const data = ctx.getImageData(0, 0, width, height).data;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / maxSamples)));
  const pixels = [];
  let shadow = 0, mid = 0, highlight = 0;
  let satSum = 0, warmSum = 0;
  const hueBuckets = new Array(12).fill(0);
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 8) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      pixels.push({ r, g, b });
      const lum = luma(r, g, b);
      if (lum < 0.2) shadow += 1;
      else if (lum > 0.8) highlight += 1;
      else mid += 1;
      const hsl = rgbToHsl(r, g, b);
      satSum += hsl.s;
      warmSum += r - b;
      if (hsl.s > 0.12) hueBuckets[Math.min(11, Math.floor(hsl.h / 30))] += 1;
    }
  }
  const total = pixels.length;
  if (!total) return { ok: false, reason: 'empty' };
  // Median cut proposes the colours; the shares come from assigning every sampled pixel to its
  // nearest one. Counting the boxes instead split a dominant colour in two and dropped a small one.
  const seeds = medianCut(pixels, paletteSize);
  const sums = seeds.map(() => ({ r: 0, g: 0, b: 0, n: 0 }));
  for (const p of pixels) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < seeds.length; i += 1) {
      const d = (p.r - seeds[i].r) ** 2 + (p.g - seeds[i].g) ** 2 + (p.b - seeds[i].b) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    sums[best].r += p.r; sums[best].g += p.g; sums[best].b += p.b; sums[best].n += 1;
  }
  const palette = sums
    .filter((s2) => s2.n > 0)
    .map((s2) => {
      const c = { r: s2.r / s2.n, g: s2.g / s2.n, b: s2.b / s2.n };
      return { ...c, hex: hex(c), share: Math.round((s2.n / total) * 1000) / 10 };
    })
    .sort((a, b) => b.share - a.share);

  // How far apart are the colours the design leans on? Two colours that read the same are a design
  // problem even when the palette looks varied.
  let closest = null;
  for (let i = 0; i < palette.length; i += 1) {
    for (let j = i + 1; j < palette.length; j += 1) {
      const c = contrast(palette[i], palette[j]);
      if (closest === null || c < closest.contrast) closest = { a: palette[i].hex, b: palette[j].hex, contrast: c };
    }
  }
  const darkest = palette.reduce((a, b) => (luminance(a.r, a.g, a.b) <= luminance(b.r, b.g, b.b) ? a : b));
  const lightest = palette.reduce((a, b) => (luminance(a.r, a.g, a.b) >= luminance(b.r, b.g, b.b) ? a : b));

  // Hue relationship, from the buckets that actually carry colour.
  const coloured = hueBuckets.reduce((n, v) => n + v, 0);
  const topHues = hueBuckets
    .map((count, i) => ({ hue: i * 30 + 15, share: coloured ? count / coloured : 0 }))
    .filter((h) => h.share > 0.12)
    .sort((a, b) => b.share - a.share);
  let harmony = 'neutral';
  let harmonyDetail = '';
  if (topHues.length === 1) { harmony = 'monochrome'; harmonyDetail = `${topHues[0].hue}°`; }
  else if (topHues.length === 2) {
    const diff = Math.abs(topHues[0].hue - topHues[1].hue);
    const gap = Math.min(diff, 360 - diff);
    harmony = gap < 40 ? 'analogous' : gap > 140 ? 'complementary' : 'split';
    harmonyDetail = `${Math.round(gap)}°`;
  } else if (topHues.length >= 3) {
    harmony = 'triadic-or-more';
    harmonyDetail = topHues.slice(0, 3).map((h) => `${h.hue}°`).join(' · ');
  }

  return {
    ok: true,
    sampled: total,
    step,
    palette,
    lighting: {
      shadows: Math.round((shadow / total) * 100),
      midtones: Math.round((mid / total) * 100),
      highlights: Math.round((highlight / total) * 100)
    },
    saturation: Math.round((satSum / total) * 100),
    temperature: Math.round(warmSum / total),
    temperatureVerdict: warmSum / total > 8 ? 'warm' : warmSum / total < -8 ? 'cool' : 'neutral',
    contrast: {
      closest,
      range: contrast(darkest, lightest),
      darkest: darkest.hex,
      lightest: lightest.hex
    },
    harmony,
    harmonyDetail,
    hues: topHues
  };
}

export function describeAnalysis(a, ar = true) {
  if (!a || !a.ok) return ar ? 'مفيش بكسلات تتحلّل.' : 'No pixels to analyse.';
  const L = (x, y) => (ar ? x : y);
  return [
    `${L('ألوان', 'Colours')}: ${a.palette.slice(0, 4).map((p) => `${p.hex} ${p.share}%`).join(' · ')}`,
    `${L('إضاءة', 'Lighting')}: ${L('ظل', 'shadow')} ${a.lighting.shadows}% · ${L('وسط', 'mid')} ${a.lighting.midtones}% · ${L('ضوء', 'highlight')} ${a.lighting.highlights}%`,
    `${L('حرارة', 'Temperature')}: ${a.temperature} (${a.temperatureVerdict})`,
    `${L('علاقة الألوان', 'Harmony')}: ${a.harmony} ${a.harmonyDetail}`
  ].join('\n');
}
