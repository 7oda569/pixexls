// The tournament (req. 7 of Mahmoud's recipe, in the editor): four attempts, measured against each other,
// and the strongest thing in each one kept — a frame, a light, a palette.
//
// This is not a model judging pictures. Every number below is read off the pixels the app already holds:
// edge energy for sharpness, p5/p95 for contrast, distance from the brief's own hexes for palette match,
// and coverage for how much of the frame the subject takes. A measured winner can be argued with; a
// model's opinion cannot. Each metric says what it is and what it cannot see.

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const rgb = (hex) => {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
};

export function scoreImage(img, { palette = [] } = {}) {
  const { data, width, height } = img || {};
  if (!data || !width || !height) return { ok: false, reason: 'noPixels' };
  // One luminance plane, so every metric reads the same numbers.
  const L = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) L[p] = lum(data[i], data[i + 1], data[i + 2]);

  // Sharpness: mean absolute Laplacian, which is high on a crisp edge and near zero on a blurred frame.
  let edge = 0; let n = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - width] - L[i + width];
      edge += Math.abs(v); n += 1;
    }
  }
  const edgeMean = n ? edge / n : 0;
  const sharpness = Math.max(0, Math.min(100, Math.round((edgeMean / 18) * 100)));

  // Contrast in stops between the 5th and 95th percentile: the same measure the reference reader uses.
  const sorted = Float32Array.from(L).sort();
  const p5 = sorted[Math.floor(sorted.length * 0.05)] || 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const stops = Number((Math.log2((p95 + 1) / (p5 + 1))).toFixed(1));
  const contrast = Math.max(0, Math.min(100, Math.round((stops / 6) * 100)));

  // Palette match: how close the picture's own colours come to the hexes the brief asked for.
  let paletteMatch = null;
  if (palette && palette.length) {
    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      b.n += 1; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
      buckets.set(key, b);
    }
    const top = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]);
    const worst = palette.map((hex) => {
      const [r, g, b] = rgb(hex);
      return Math.min(...top.map(([r2, g2, b2]) => Math.sqrt((r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2)));
    });
    const avg = worst.reduce((a, b) => a + b, 0) / (worst.length || 1);
    paletteMatch = Math.max(0, Math.min(100, Math.round(100 - (avg / 4.4))));
  }

  // Subject: share of pixels far enough from the frame's mean to be something, not backdrop.
  const mean = L.reduce((a, b) => a + b, 0) / (L.length || 1);
  let subj = 0;
  for (let p = 0; p < L.length; p += 1) if (Math.abs(L[p] - mean) > 28) subj += 1;
  const subjectScale = Math.round((subj / (L.length || 1)) * 100);

  const total = Math.round(
    sharpness * 0.3
    + contrast * 0.3
    + (paletteMatch == null ? contrast * 0.3 : paletteMatch * 0.25)
    + Math.max(0, 100 - Math.abs(subjectScale - 30) * 2) * 0.15
  );

  return { ok: true, sharpness, contrast, stops, paletteMatch, subjectScale, total };
}

const METRICS = [
  { id: 'sharpness', ar: 'الحدّة', why: 'طاقة الحواف في البكسلات' },
  { id: 'contrast', ar: 'التباين', why: 'من p5 لـp95 بالـstops' },
  { id: 'paletteMatch', ar: 'تطابق البالِت', why: 'أقرب ألوان الصورة لهيكس البريف' },
  { id: 'subjectScale', ar: 'حجم الموضوع', why: 'نسبة البكسلات اللي مش خلفية' }
];

// Who won what. A design can win the palette and lose the contrast — that is the point of the list.
export function rank(items = []) {
  const rows = items.filter((x) => x && x.score && x.score.ok);
  if (rows.length < 2) return { ok: false, reason: 'tooFew', message_ar: 'محتاج محاولتين على الأقل عشان المقارنة تبقى مقارنة.' };
  const leaders = {};
  for (const m of METRICS) {
    let best = null;
    for (const r of rows) {
      const v = r.score[m.id];
      if (v == null) continue;
      if (!best || v > best.value) best = { id: r.id, value: v };
    }
    leaders[m.id] = best;
  }
  const sorted = [...rows].sort((a, b) => b.score.total - a.score.total);
  return { ok: true, rows: sorted, leaders, metrics: METRICS, winner: sorted[0] && sorted[0].id };
}

// The merged brief: take the choice that produced the strongest number in each field, and say which
// attempt it came from. Nothing is invented — every line points at a design that was actually generated.
export function mergeBrief(result, attempts = []) {
  if (!result || !result.ok) return { ok: false, reason: 'noRank' };
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const picks = [];
  const take = (metric, field, label) => {
    const lead = result.leaders[metric];
    const a = lead && byId.get(lead.id);
    if (!a) return;
    picks.push({ metric, field, value: a.choices[field], from: lead.id, number: lead.value, label });
  };
  take('subjectScale', 'frame', 'الفريم');
  take('contrast', 'light', 'الإضاءة');
  take('paletteMatch', 'mood', 'المزاج والبالِت');
  take('sharpness', 'angle', 'الزاوية');
  return {
    ok: picks.length > 0,
    picks,
    summary: picks.map((p) => `${p.label}: من المحاولة ${p.from} (${p.number})`).join(' · ')
  };
}
