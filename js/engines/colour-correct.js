// Colour correction (req. 58) — measured from the pixels, not guessed.
//
// What it does, in the order a photo editor does it:
//   1. find the real black and white points from the histogram (0.5% and 99.5% of the pixels),
//      so a washed-out photo gets its full range back instead of a global brightness push;
//   2. find the colour cast by the grey-world rule: if the average pixel of a scene should be grey,
//      then the channel whose mean is higher is the one that is tinting everything;
//   3. apply per-channel levels and gain as one lookup table, mixed in by strength.
// Every number it reports (black point, white point, cast, gains) is measured, so the panel can show
// what it saw and what it changed instead of saying "enhanced".
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function measureColour(image, { sample = 2 } = {}) {
  const { data, width, height } = image;
  const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
  let n = 0, sr = 0, sg = 0, sb = 0, low = 0, high = 0;
  const step = Math.max(1, sample | 0) * 4;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 8) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    hr[r]++; hg[g]++; hb[b]++;
    sr += r; sg += g; sb += b; n++;
    if (r < 4 && g < 4 && b < 4) low++;
    if (r > 251 && g > 251 && b > 251) high++;
  }
  if (!n) return { ok: false, reason: 'noPixels' };
  const pct = (h, p, total = n) => {
    const target = total * p;
    let acc = 0;
    for (let v = 0; v < 256; v++) { acc += h[v]; if (acc >= target) return v; }
    return 255;
  };
  const black = [pct(hr, 0.005), pct(hg, 0.005), pct(hb, 0.005)];
  const white = [pct(hr, 0.995), pct(hg, 0.995), pct(hb, 0.995)];
  const mean = [sr / n, sg / n, sb / n];
  const grey = (mean[0] + mean[1] + mean[2]) / 3;
  const gains = mean.map((m) => (m > 0.5 ? Math.min(2, Math.max(0.5, grey / m)) : 1));
  const cast = mean.map((m) => Math.round((m - grey) * 100) / 100);
  const spread = grey > 0 ? (Math.max(...mean) - Math.min(...mean)) / grey : 0;
  return {
    ok: true, pixels: n, hist: [hr, hg, hb], black, white, mean: mean.map((m) => Math.round(m * 10) / 10), gains, cast, spread,
    clippedLow: Math.round((low / n) * 1000) / 10, clippedHigh: Math.round((high / n) * 1000) / 10,
    warm: cast[0] > 1.5, cool: cast[2] > 1.5
  };
}

// The correction itself. `strength` 0..100 mixes between the original pixel and the corrected one, so
// a heavy-handed automatic fix can always be dialled back without a second tool.
export function correctColour(image, { strength = 100, levels = true, balance = true } = {}) {
  const m = measureColour(image);
  if (!m.ok) return { ok: false, reason: m.reason };
  const k = Math.max(0, Math.min(100, strength)) / 100;
  if (k === 0) return { ok: true, unchanged: true, before: m, after: m, lut: null };
  // Balance first, then levels: the grey-world gain changes each channel's histogram, so measuring the
  // black and white points on the balanced image is what keeps a warm photo from turning cold. Doing it
  // the other way round (levels on the original, then the original's gains) double-corrects and flips
  // the cast — that showed up in the first measurement as red 144 -> 112 with blue 105 -> 150.
  const gainLut = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  const lut = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  for (let c = 0; c < 3; c++) {
    const gain = balance ? m.gains[c] : 1;
    const h2 = new Uint32Array(256);
    for (let v = 0; v < 256; v++) {
      const g = clamp255(v * gain);
      gainLut[c][v] = Math.round(g);
      h2[Math.round(g)] += m.hist[c][v];
    }
    let lo = levels ? pctOf(h2, 0.005, m.pixels) : 0;
    let hi = levels ? pctOf(h2, 0.995, m.pixels) : 255;
    // A flat channel has no range to stretch; give it 8 levels of room instead of dividing by zero.
    if (hi - lo < 8) { lo = Math.max(0, lo - 8); hi = Math.min(255, hi + 8); }
    for (let v = 0; v < 256; v++) {
      const balanced = gainLut[c][v];
      const stretched = ((balanced - lo) / (hi - lo)) * 255;
      const target = clamp255(stretched);
      lut[c][v] = Math.round(v + (target - v) * k);
    }
  }
  const { data } = image;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = lut[0][data[i]];
    out[i + 1] = lut[1][data[i + 1]];
    out[i + 2] = lut[2][data[i + 2]];
    out[i + 3] = data[i + 3];
  }
  const after = measureColour({ data: out, width: image.width, height: image.height });
  return { ok: true, data: out, width: image.width, height: image.height, before: m, after, lut, gains: m.gains };
}

function pctOf(h, p, total) {
  const target = total * p;
  let acc = 0;
  for (let v = 0; v < 256; v++) { acc += h[v]; if (acc >= target) return v; }
  return 255;
}

// One line a person can read: what the image looked like, and what changed.
export function describeCorrection(r, ar = true) {
  if (!r || !r.ok) return ar ? 'مفيش بكسلات تتقاس.' : 'No pixels to measure.';
  const b = r.before, a = r.after;
  const g = (o) => o.mean.map((v) => Math.round(v)).join('/');
  const d = (x) => Math.round(x * 100) / 100;
  // Numbers are wrapped in LRI/PDI isolates and the change is written as words ("من X إلى Y") instead
  // of an arrow: in an RTL line the bidi algorithm flips an arrow and the "before" triplet ends up on
  // the wrong side of it, which reads as if the correction went the other way.
  const LRI = '\u2066', PDI = '\u2069';
  const iso = (v) => LRI + v + PDI;
  if (ar) {
    return `الرمادي قبل ${iso(g(b))} بعد ${iso(g(a))} · الصبغة من ${iso(d(b.spread * 100) + '%')} إلى ${iso(d(a.spread * 100) + '%')} · أسود من ${iso(b.black.join('/'))} إلى ${iso(a.black.join('/'))} · أبيض من ${iso(b.white.join('/'))} إلى ${iso(a.white.join('/'))}`;
  }
  return `grey ${iso(g(b))} then ${iso(g(a))} · cast from ${iso(d(b.spread * 100) + '%')} to ${iso(d(a.spread * 100) + '%')} · black from ${iso(b.black.join('/'))} to ${iso(a.black.join('/'))} · white from ${iso(b.white.join('/'))} to ${iso(a.white.join('/'))}`;
}
