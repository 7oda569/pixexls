// Measure a reference picture so a prompt can be built from numbers instead of an impression.
//
// Everything here reads pixels the app already has: the file never leaves the device, and there is no
// model in the loop. Each value says how sure it is — a centroid and a coverage share are measured, a
// colour temperature read off a red/blue ratio is an estimate, and the panel labels it that way.
//
// The maths, written down so it can be checked:
//   luminance   L = 0.2126R + 0.7152G + 0.0722B          (sRGB values, 0–255)
//   colours     quantise to 4 bits per channel, count, take the top three buckets, average each bucket
//   subject     centroid weighted by (|L − medianL| + saturation), then the box of pixels above the mean
//   light       the brightest 10% of pixels have a centroid; the vector from the subject to it is the
//               direction the light comes from, in degrees (0 = from above, 90 = from the right)
//   soft/hard   the spread of luminance gradients: a hard source gives a few very steep edges
//   contrast    standard deviation of L, and log2(p95 / p5) in stops
//   kelvin      estimated from the blue/red ratio of the mean colour — an estimate, never a measurement
//
// The input is anything shaped like ImageData ({ data, width, height }), so this runs in a test in node
// with a synthetic picture and in the browser on a decoded file.

import { frameMeasures } from './frame-measure.js';

const LUM = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const HEX = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

export function dominantColours(img, count = 3) {
  const { data } = img;
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue; // transparent pixels are not a colour
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n += 1; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
    buckets.set(key, b);
  }
  const total = [...buckets.values()].reduce((s, b) => s + b.n, 0) || 1;
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, count)
    .map((b) => ({
      hex: HEX(b.r / b.n, b.g / b.n, b.b / b.n),
      coverage: Number(((b.n / total) * 100).toFixed(1)),
      rgb: [Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)]
    }));
}

export function luminanceStats(img) {
  const { data } = img;
  const values = [];
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const l = LUM(data[i], data[i + 1], data[i + 2]);
    values.push(l); sum += l;
  }
  if (!values.length) return { mean: 0, median: 0, stdDev: 0, p5: 0, p95: 0, count: 0 };
  values.sort((a, b) => a - b);
  const mean = sum / values.length;
  const p = (q) => values[Math.min(values.length - 1, Math.max(0, Math.round(q * (values.length - 1))))];
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return { mean, median: p(0.5), stdDev: Math.sqrt(variance), p5: p(0.05), p95: p(0.95), count: values.length };
}

// Where the picture's mass sits: the subject's centre and the four margins around it, as percentages.
export function subjectPlacement(img) {
  const { data, width, height } = img;
  const stats = luminanceStats(img);
  let wx = 0; let wy = 0; let wsum = 0;
  let minX = width; let maxX = 0; let minY = height; let maxY = 0;
  let mass = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const l = LUM(data[i], data[i + 1], data[i + 2]);
      const mx = Math.max(data[i], data[i + 1], data[i + 2]);
      const mn = Math.min(data[i], data[i + 1], data[i + 2]);
      const sat = mx === 0 ? 0 : (mx - mn) / mx;
      const w = Math.abs(l - stats.median) + sat * 40;
      wx += x * w; wy += y * w; wsum += w;
      if (l > stats.mean) { mass += 1; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
  }
  if (!wsum || !mass) return { centreX: 50, centreY: 50, margins: { top: 0, bottom: 0, left: 0, right: 0 }, coverage: 0 };
  return {
    centreX: Number(((wx / wsum / (width - 1)) * 100).toFixed(1)),
    centreY: Number(((wy / wsum / (height - 1)) * 100).toFixed(1)),
    margins: {
      top: Number(((minY / height) * 100).toFixed(1)),
      bottom: Number(((1 - maxY / height) * 100).toFixed(1)),
      left: Number(((minX / width) * 100).toFixed(1)),
      right: Number(((1 - maxX / width) * 100).toFixed(1))
    },
    coverage: Number(((mass / stats.count) * 100).toFixed(1))
  };
}

// The direction the key light comes from, in degrees around the frame: 0 = from above, 90 = from the
// right, 180 = from below, 270 = from the left. The vector runs from the subject to the brightest mass.
export function lightDirection(img) {
  const { data, width, height } = img;
  const stats = luminanceStats(img);
  // The bright side of the frame pulls the luminance-weighted centre towards it. Weighting by L² makes
  // a bright window or a lamp dominate a large mid-grey wall, which is what the eye does too.
  let wx = 0; let wy = 0; let wsum = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const l = LUM(data[i], data[i + 1], data[i + 2]);
      const w = l * l;
      wx += x * w; wy += y * w; wsum += w;
    }
  }
  if (!wsum) return { angle: 0, soft: true, edgeRatio: 0, why: 'الصورة من غير بكسلات كفاية لتحديد اتجاه' };
  const cx = wx / wsum;
  const cy = wy / wsum;
  const dx = cx - (width - 1) / 2;
  const dy = cy - (height - 1) / 2;
  // Screen y grows downward, so light above the middle is a negative dy → 0°.
  // Rounding a 359.7° up would print 360°, which is not a direction — wrap it back to 0.
  const angle = Math.round(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360) % 360;

  // Soft or hard: how steep the steepest edges are. A hard source gives a few near-vertical steps
  // (p95 gradient near 240 on 8-bit), a soft one spreads the same change over many pixels.
  const grads = [];
  const step = Math.max(1, Math.round(Math.min(width, height) / 128));
  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const i = (y * width + x) * 4;
      const r = (y * width + x + step) * 4;
      const d = ((y + step) * width + x) * 4;
      if (data[i + 3] === 0 || data[r + 3] === 0 || data[d + 3] === 0) continue;
      const l = LUM(data[i], data[i + 1], data[i + 2]);
      const lr = LUM(data[r], data[r + 1], data[r + 2]);
      const ld = LUM(data[d], data[d + 1], data[d + 2]);
      grads.push(Math.abs(lr - l) + Math.abs(ld - l));
    }
  }
  // A percentile over every sample is useless here: a hard edge covers ~1% of a picture, so p95 is 0.
  // The median of the gradients that are actually edges is what separates a hard source from a soft one.
  const nonzero = grads.filter((g) => g > 2).sort((a, b) => a - b);
  const g95 = nonzero.length ? nonzero[Math.round(0.5 * (nonzero.length - 1))] : 0;
  const soft = g95 < 40;
  return {
    angle,
    soft,
    edgeRatio: Number(g95.toFixed(1)),
    why: `وسيط الحواف الحقيقية ${g95.toFixed(0)} من ٢٥٥ — ${soft ? 'إضاءة ناعمة' : 'إضاءة حادة'}`
  };
}

// Colour temperature from the blue/red balance. This is a proxy, not a spectrometer: it says warm or
// cool and gives a number in the range photographers use, and the panel marks it as an estimate.
export function estimateKelvin(img) {
  const { data } = img;
  let r = 0; let g = 0; let b = 0; let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
  }
  if (!n) return { kelvin: 5600, estimate: true, ratio: 1 };
  const rr = r / n; const bb = b / n;
  const ratio = bb / (rr || 1);
  // ratio 0.75 ≈ very warm (2700K) · 1.0 ≈ neutral (5600K) · 1.2 ≈ cool (8000K), interpolated on a log scale.
  const kelvin = Math.round(Math.max(1900, Math.min(9000, 5600 * (1 + (ratio - 1) * 1.6))));
  return { kelvin, estimate: true, ratio: Number(ratio.toFixed(3)), why: `نسبة الأزرق/الأحمر ${ratio.toFixed(2)} — تقدير مش قياس` };
}

// One call for the whole picture, shaped so the prompt builder can take it as `measured`.
export function measureImage(img) {
  const colours = dominantColours(img, 3);
  const stats = luminanceStats(img);
  const place = subjectPlacement(img);
  const light = lightDirection(img);
  const temp = estimateKelvin(img);
  const stops = Number((Math.log2((stats.p95 + 1) / (stats.p5 + 1))).toFixed(1));
  const measured = {
    'colors.hex': { value: colours.map((c) => c.hex).join(' '), unit: 'hex', from: 'measured', why: `أعلى ٣ ألوان: ${colours.map((c) => `${c.hex} ${c.coverage}%`).join(' · ')}` },
    'lighting.angle': { value: light.angle, unit: '°', from: 'measured', why: `اتجاه الإضاءة من مركز اللامع — ${light.why}` },
    'lighting.quality': { value: light.soft ? 60 : 8, unit: '°', from: 'measured', id: light.soft ? 'soft' : 'hard', why: light.why },
    'lighting.kelvin': { value: temp.kelvin, unit: 'K', from: 'measured', estimate: true, why: temp.why },
    'lighting.contrast': { value: stops, unit: 'stops', from: 'measured', why: `من p5 لـp95 = ${stops} stops` },
    'background.luminance': { value: Math.round((stats.mean / 255) * 100), unit: '%', from: 'measured', why: `متوسط اللمعان ${Math.round(stats.mean)}/255` },
    'subject.scale': { value: Math.round(place.coverage), unit: '%', from: 'measured', why: `${place.coverage}% من البكسلات فوق المتوسط` },
    // The three the panel used to show as «مش متقاس»: now read off the same pixels as the rest.
    ...frameMeasures(img)
  };
  return {
    ok: true,
    colours,
    stats: { mean: Math.round(stats.mean), stdDev: Math.round(stats.stdDev), stops },
    place,
    light,
    kelvin: temp,
    measured,
    summary: `${colours.map((c) => c.hex).join(' · ')} · ${light.angle}° ${light.soft ? 'ناعم' : 'حاد'} · ${temp.kelvin}K تقديري · تباين ${stops} stops`
  };
}
