// GENERATED COPY of js/engines/layout-intelligence.js — synced by tools/sync-api-engines.py so the Edge Function can run
// the same engine the browser runs. Edit the original, then re-run the sync.
// Layout intelligence — thirteen dimensions of a layout, each measured, each weighted by what the
// design is for. A logo is not judged like a brochure, and a poster is not judged like a dashboard:
// the same numbers score differently because the weights come from the design type and its goal.
// Nothing here is a verdict; every dimension reports the measurement behind its number.

export const DESIGN_TYPES = [
  { id: 'poster', ar: 'بوستر / إعلان', en: 'Poster / ad' },
  { id: 'social', ar: 'سوشيال ميديا', en: 'Social media' },
  { id: 'logo', ar: 'لوجو / هوية', en: 'Logo / identity' },
  { id: 'print', ar: 'مطبوعات', en: 'Print' },
  { id: 'web', ar: 'واجهة ويب', en: 'Web UI' }
];

export const GOALS = [
  { id: 'attention', ar: 'جذب الانتباه', en: 'Get attention' },
  { id: 'sell', ar: 'بيع / تحويل', en: 'Sell' },
  { id: 'inform', ar: 'تعريف / شرح', en: 'Inform' },
  { id: 'identity', ar: 'هوية / التزام', en: 'Identity' }
];

// Weights sum to 1 per type. They are a starting opinion, written down so it can be argued with.
const WEIGHTS = {
  poster: { hierarchy: 0.16, focus: 0.14, contrast: 0.12, whitespace: 0.10, balance: 0.10, composition: 0.10, alignment: 0.08, proximity: 0.06, rhythm: 0.04, repetition: 0.04, margins: 0.03, path: 0.02, grid: 0.01 },
  social: { hierarchy: 0.15, focus: 0.15, contrast: 0.14, whitespace: 0.10, balance: 0.08, composition: 0.08, proximity: 0.07, alignment: 0.07, repetition: 0.05, rhythm: 0.04, margins: 0.03, path: 0.02, grid: 0.02 },
  logo: { focus: 0.18, balance: 0.16, whitespace: 0.14, repetition: 0.12, contrast: 0.10, composition: 0.08, alignment: 0.08, proximity: 0.05, hierarchy: 0.04, rhythm: 0.02, grid: 0.02, path: 0.01, margins: 0.00 },
  print: { margins: 0.14, grid: 0.13, hierarchy: 0.12, alignment: 0.11, whitespace: 0.10, contrast: 0.09, proximity: 0.08, balance: 0.07, repetition: 0.06, composition: 0.04, rhythm: 0.03, focus: 0.02, path: 0.01 },
  web: { grid: 0.15, alignment: 0.14, contrast: 0.13, hierarchy: 0.12, proximity: 0.10, whitespace: 0.09, margins: 0.08, balance: 0.06, repetition: 0.05, composition: 0.04, focus: 0.02, rhythm: 0.01, path: 0.01 }
};

// A goal nudges the same weights: attention wants a focal point and contrast, identity wants calm.
const GOAL_NUDGE = {
  attention: { focus: 1.4, contrast: 1.3 },
  sell: { focus: 1.3, hierarchy: 1.2, proximity: 1.1 },
  inform: { hierarchy: 1.3, grid: 1.2, alignment: 1.15 },
  identity: { balance: 1.3, repetition: 1.25, whitespace: 1.15 }
};

import { contrastRatio } from './design-analysis.js';

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const R = (v) => Math.round(v);
const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const cv = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  if (!m) return 0;
  const v = mean(a.map((x) => (x - m) ** 2));
  return Math.sqrt(v) / m;
};

// Score for a value that should sit inside a band: full marks inside, tapering outside.
function band(value, lo, hi, soft = 0.5) {
  if (value >= lo && value <= hi) return 100;
  const span = Math.max(1e-6, hi - lo);
  const d = value < lo ? (lo - value) / (span * soft) : (value - hi) / (span * soft);
  return clamp(100 - d * 100);
}

export function weightsFor(type = 'poster', goal = 'attention') {
  const base = { ...(WEIGHTS[type] || WEIGHTS.poster) };
  const nudge = GOAL_NUDGE[goal] || {};
  for (const [k, f] of Object.entries(nudge)) if (base[k] !== undefined) base[k] *= f;
  const total = Object.values(base).reduce((s, v) => s + v, 0) || 1;
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = Math.round((v / total) * 1000) / 1000;
  return out;
}

const NAMES = {
  hierarchy: { ar: 'التسلسل البصري', en: 'Visual hierarchy' },
  balance: { ar: 'التوازن', en: 'Balance' },
  composition: { ar: 'التكوين', en: 'Composition' },
  alignment: { ar: 'المحاذاة', en: 'Alignment' },
  proximity: { ar: 'التقارب', en: 'Proximity' },
  repetition: { ar: 'التكرار', en: 'Repetition' },
  rhythm: { ar: 'الإيقاع', en: 'Rhythm' },
  contrast: { ar: 'التباين', en: 'Contrast' },
  whitespace: { ar: 'المساحة البيضاء', en: 'Whitespace' },
  margins: { ar: 'الهوامش', en: 'Margins' },
  focus: { ar: 'نقطة التركيز', en: 'Focal point' },
  path: { ar: 'المسار البصري', en: 'Visual path' },
  grid: { ar: 'الشبكة', en: 'Grid' }
};

export function dimensionName(id, ar = true) {
  return (NAMES[id] || { ar: id, en: id })[ar ? 'ar' : 'en'];
}

function textSizes(doc) {
  return (doc.layers || [])
    .filter((l) => l.visible !== false && l.type === 'text' && l.text && String(l.text).trim())
    .map((l) => Math.round(l.size || 0))
    .filter((s) => s > 0)
    .sort((a, b) => b - a);
}

// Thirteen measurements. Each returns a score plus the numbers it was computed from.
function measureHierarchy({ doc, geo }) {
  const sizes = textSizes(doc);
  if (sizes.length < 2) return { score: null, note: 'محتاج نصين على الأقل عشان التسلسل يتقاس.', measured: { texts: sizes.length } };
  const levels = [...new Set(sizes)];
  const steps = [];
  for (let i = 1; i < levels.length; i += 1) steps.push(levels[i - 1] / levels[i]);
  const strong = steps.filter((s) => s >= 1.25).length;
  const score = clamp(40 + strong * 25 + (levels.length >= 3 ? 10 : 0) - Math.max(0, levels.length - 5) * 8);
  return {
    score,
    measured: { sizes: levels.slice(0, 6), steps: steps.slice(0, 5).map((s) => Math.round(s * 100) / 100), strongSteps: strong },
    note: strong >= 2
      ? `فيه ${strong} قفلة مقاس واضحة (≥١٫٢٥×) بين ${levels.length} مستوى — العين بتعرف تبدأ منين.`
      : `المقاسات قريبة من بعضها (${levels.length} مستوى و${strong} قفلة واضحة) — مفيش عنوان بيقود.`
  };
}

function measureBalance({ geo }) {
  const d = Math.hypot(geo.balance.horizontal, geo.balance.vertical);
  return {
    score: R(clamp(100 - d * 160)),
    measured: { horizontal: geo.balance.horizontal, vertical: geo.balance.vertical, offCentre: Math.round(d * 100) / 100 },
    note: `مركز الثقل بعيد عن نص اللوحة بـ${Math.round(d * 100)}٪ — ${d <= 0.08 ? 'متوازن' : d <= 0.18 ? 'مايل شوية' : 'مايل بشكل واضح'}.`
  };
}

function measureComposition({ geo }) {
  const { thirdsHits, goldenHits } = geo.grid;
  const W = geo.size.width, H = geo.size.height;
  const quads = [0, 0, 0, 0];
  for (const b of geo.boxes) {
    const qx = b.x + b.w / 2 < W / 2 ? 0 : 1;
    const qy = b.y + b.h / 2 < H / 2 ? 0 : 1;
    quads[qy * 2 + qx] += 1;
  }
  const used = quads.filter((q) => q > 0).length;
  const spread = used / 4;
  const anchors = Math.min(2, thirdsHits) * 15 + Math.min(1, goldenHits) * 10;
  return {
    score: clamp(35 + spread * 45 + anchors),
    measured: { thirdsHits, goldenHits, quadrantsUsed: used, quadrants: quads },
    note: `${used} من ٤ أرباع فيها محتوى، و${thirdsHits} عنصر على تقاطعات التثليث — ${used >= 3 ? 'توزيع بيستخدم اللوحة' : 'المحتوى متكدّس في ناحية'}.`
  };
}

function measureAlignment({ geo }) {
  const keys = ['left', 'right', 'centreX', 'top', 'bottom', 'middleY'];
  let aligned = 0;
  const seen = new Set();
  const axes = [];
  for (const k of keys) {
    for (const g of geo.alignments[k]) {
      axes.push({ axis: k, at: g.at, count: g.layers.length });
      for (const id of g.layers) {
        if (!seen.has(id)) { seen.add(id); aligned += 1; }
      }
    }
  }
  const total = Math.max(1, geo.contentLayers);
  const ratio = Math.min(1, aligned / total);
  return {
    score: clamp(ratio * 100 + Math.min(3, axes.length) * 5),
    measured: { alignedLayers: aligned, contentLayers: total, axes: axes.slice(0, 6) },
    note: `${aligned} من ${total} عنصر على محور مشترك (${axes.length} محور) — ${ratio >= 0.6 ? 'محاذاة واضحة' : 'العناصر ماشية كل واحد لوحده'}.`
  };
}

function measureProximity({ geo }) {
  const boxes = geo.boxes;
  if (boxes.length < 2) return { score: null, note: 'محتاج عنصرين على الأقل.', measured: { items: boxes.length } };
  const near = boxes.map((b) => {
    let best = Infinity;
    for (const o of boxes) {
      if (o.id === b.id) continue;
      const dx = Math.max(0, Math.max(b.x - (o.x + o.w), o.x - (b.x + b.w)));
      const dy = Math.max(0, Math.max(b.y - (o.y + o.h), o.y - (b.y + b.h)));
      best = Math.min(best, Math.hypot(dx, dy));
    }
    return Math.round(best);
  });
  const spread = cv(near);
  return {
    score: clamp(100 - spread * 70),
    measured: { nearestGaps: near.slice(0, 8), variation: Math.round(spread * 100) / 100 },
    note: `المسافات لأقرب جار بتتفاوت ${Math.round(spread * 100)}٪ — ${spread <= 0.35 ? 'العناصر القريبة بتبان مجموعة' : 'مفيش تجميع واضح، كل عنصر سايب لوحده'}.`
  };
}

function measureRepetition({ doc, geo }) {
  const sizes = textSizes(doc);
  const sizeCount = new Map();
  sizes.forEach((s) => sizeCount.set(s, (sizeCount.get(s) || 0) + 1));
  const repeatedSizes = [...sizeCount.values()].filter((n) => n > 1).length;
  const widths = geo.boxes.map((b) => b.w);
  const widthCount = new Map();
  widths.forEach((w) => widthCount.set(w, (widthCount.get(w) || 0) + 1));
  const repeatedWidths = [...widthCount.values()].filter((n) => n > 1).length;
  const score = clamp(30 + repeatedSizes * 20 + repeatedWidths * 10);
  return {
    score,
    measured: { repeatedSizes, repeatedWidths, distinctSizes: sizeCount.size },
    note: `${repeatedSizes} مقاس نص و${repeatedWidths} عرض بيتكرروا — ${repeatedSizes + repeatedWidths >= 2 ? 'فيه نظام متكرر' : 'كل عنصر بمقاس مختلف'}.`
  };
}

function measureRhythm({ geo }) {
  const boxes = [...geo.boxes].sort((a, b) => a.y - b.y);
  const gaps = [];
  for (let i = 1; i < boxes.length; i += 1) {
    const g = boxes[i].y - (boxes[i - 1].y + boxes[i - 1].h);
    if (g >= 0) gaps.push(g);
  }
  if (gaps.length < 2) return { score: null, note: 'محتاج ٣ صفوف على الأقل عشان الإيقاع يتقاس.', measured: { rows: boxes.length } };
  const spread = cv(gaps);
  return {
    score: clamp(100 - spread * 90),
    measured: { gaps: gaps.slice(0, 8), variation: Math.round(spread * 100) / 100 },
    note: `المسافات الرأسية بين الصفوف بتتفاوت ${Math.round(spread * 100)}٪ — ${spread <= 0.4 ? 'إيقاع منتظم' : 'الإيقاع متكسّر'}.`
  };
}

// Contrast here means one thing: can the text be read against the page it sits on. Palette-wide
// minimums punish a design for two decorative colours that never touch each other.
function measureContrast({ doc, analysis }) {
  const bgHex = doc.background === 'color' ? doc.backgroundColor : (doc.background === 'gradient' ? '#808080' : '#ffffff');
  const bg = hexToRgb(bgHex) || [255, 255, 255];
  const texts = (doc.layers || []).filter((l) => l.visible !== false && l.type === 'text' && l.text && String(l.text).trim());
  const ratios = texts.map((l) => contrastRatio(hexToRgb(l.color) || [0, 0, 0], bg)).filter((v) => Number.isFinite(v));
  const c = analysis.colors && analysis.colors.contrast;
  const min = ratios.length ? Math.min(...ratios) : (c ? c.min : null);
  if (min === null) return { score: null, note: 'مفيش نص ولا بكسلات عشان التباين يتقاس.', measured: {} };
  const score = clamp(min >= 7 ? 100 : min >= 4.5 ? 85 : min >= 3 ? 60 : min >= 2 ? 40 : 20);
  return {
    score: R(score),
    measured: { min: Math.round(min * 100) / 100, texts: ratios.length, background: bgHex, paletteMin: c ? c.min : null },
    note: ratios.length
      ? `أقل تباين بين نص والخلفية ${Math.round(min * 100) / 100}:1 على ${texts.length} نص — ${min >= 4.5 ? 'مقروء' : min >= 3 ? 'على الحد' : 'بيضيع على الشاشة'}.`
      : `مفيش نص؛ أقل تباين في لوحة الألوان ${min}:1.`
  };
}

// Empty space is part of a composition, not a fault: the score only drops when the design is
// crowded past what the type can carry (or when the canvas is effectively empty).
function measureWhitespace({ analysis, geo, type }) {
  const neg = analysis.negative;
  if (!neg) return { score: null, note: 'محتاج بكسلات عشان الفراغ يتقاس.', measured: {} };
  const content = Math.round((1 - neg.coverage) * 1000) / 1000;
  const ceiling = { poster: 0.55, social: 0.55, logo: 0.45, print: 0.65, web: 0.5 }[type] || 0.55;
  const score = content > ceiling
    ? clamp(100 - ((content - ceiling) / 0.25) * 100)
    : content < 0.03 ? 70 : 100;
  return {
    score: R(score),
    measured: { contentShare: content, emptyShare: neg.coverage, ceiling },
    note: content > ceiling
      ? `المحتوى واخد ${Math.round(content * 100)}٪ من المساحة — أكتر من سقف النوع ده (${Math.round(ceiling * 100)}٪)، فالنفس بيضيق.`
      : `المحتوى واخد ${Math.round(content * 100)}٪ والباقي فاضي — الفراغ مش عيب، والسقف للنوع ده ${Math.round(ceiling * 100)}٪.`
  };
}

function measureMargins({ geo }) {
  const short = Math.min(geo.size.width, geo.size.height);
  const m = geo.margins;
  const min = Math.min(m.left, m.top, m.right, m.bottom);
  const ratio = min / short;
  return {
    score: clamp((ratio / 0.04) * 100),
    measured: { margins: m, min, ratio: Math.round(ratio * 1000) / 1000, target: Math.round(short * 0.04) },
    note: `أقل هامش ${min}px = ${Math.round(ratio * 100)}٪ من الضلع الأقصر (المستهدف ٤٪ ≈ ${Math.round(short * 0.04)}px).`
  };
}

function measureFocus({ geo }) {
  const areas = geo.boxes.map((b) => ({ id: b.id, area: b.w * b.h })).sort((a, b) => b.area - a.area);
  if (!areas.length) return { score: null, note: 'مفيش عناصر.', measured: {} };
  if (areas.length === 1) return { score: 70, note: 'عنصر واحد بس — التركيز مضمون بس مفيش تنافس.', measured: { items: 1 } };
  const r = areas[0].area / Math.max(1, areas[1].area);
  const competitors = areas.slice(1).filter((a) => a.area >= areas[0].area * 0.75).length;
  const score = clamp(r < 1.2 ? 35 : r <= 4 ? 100 - competitors * 12 : 80 - competitors * 8);
  return {
    score,
    measured: { dominantShare: Math.round((areas[0].area / Math.max(1, geo.boxes.reduce((s, b) => s + b.w * b.h, 0))) * 100) / 100, ratio: Math.round(r * 100) / 100, competitors },
    note: `أكبر عنصر ${Math.round(r * 100) / 100}× العنصر اللي بعده، وفيه ${competitors} عنصر بينافسه — ${r < 1.2 ? 'مفيش بطل واضح' : competitors > 1 ? 'فيه أكتر من بطل' : 'بطل واحد واضح'}.`
  };
}

function measurePath({ geo }) {
  const boxes = [...geo.boxes].sort((a, b) => (a.y - b.y) || (b.x - a.x));
  if (boxes.length < 3) return { score: null, note: 'محتاج ٣ عناصر على الأقل.', measured: { items: boxes.length } };
  let consistent = 0;
  for (let i = 1; i < boxes.length; i += 1) {
    const a = boxes[i - 1], b = boxes[i];
    const sameRow = Math.abs((a.y + a.h / 2) - (b.y + b.h / 2)) < Math.min(a.h, b.h) * 0.5;
    if (sameRow) { if (b.x <= a.x) consistent += 1; } // RTL reading: right to left inside a row
    else consistent += 1; // a new row is a normal continuation
  }
  const ratio = consistent / (boxes.length - 1);
  return {
    score: clamp(ratio * 100),
    measured: { pairs: boxes.length - 1, consistent, order: boxes.slice(0, 6).map((b) => `${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h / 2)}`) },
    note: `${consistent} من ${boxes.length - 1} انتقال بيمشي مع اتجاه القراءة (فوق لتحت، ومن اليمين للشمال) — ${ratio >= 0.8 ? 'مسار واضح' : 'العين هتلف'}.`
  };
}

function measureGrid({ geo }) {
  const xs = [...new Set(geo.boxes.map((b) => b.x))].sort((a, b) => a - b);
  if (geo.boxes.length < 3) return { score: null, note: 'محتاج ٣ عناصر عشان الشبكة تتكشف.', measured: { items: geo.boxes.length } };
  const columns = [];
  for (const x of xs) {
    const hit = columns.find((c) => Math.abs(c.at - x) <= 4);
    if (hit) { hit.n += 1; hit.at = Math.round((hit.at + x) / 2); } else columns.push({ at: x, n: 1 });
  }
  const used = columns.filter((c) => c.n > 1);
  const score = clamp(used.length >= 3 ? 90 : used.length === 2 ? 70 : used.length === 1 ? 55 : 30);
  return {
    score,
    measured: { columns: used.map((c) => c.at), columnCount: used.length },
    note: `${used.length} عمود شبكة متكرر — ${used.length >= 2 ? 'التصميم مبني على شبكة' : 'مفيش شبكة، الإحداثيات حرة'}.`
  };
}

export function layoutReport({ doc, analysis, type = 'poster', goal = 'attention' } = {}) {
  if (!doc || !analysis) return { ok: false, reason: 'noAnalysis' };
  const geo = analysis.geometry;
  if (!geo) return { ok: false, reason: 'noGeometry' };
  const ctx = { doc, analysis, geo, type, goal };
  const weights = weightsFor(type, goal);
  const dims = {
    hierarchy: measureHierarchy(ctx),
    balance: measureBalance(ctx),
    composition: measureComposition(ctx),
    alignment: measureAlignment(ctx),
    proximity: measureProximity(ctx),
    repetition: measureRepetition(ctx),
    rhythm: measureRhythm(ctx),
    contrast: measureContrast(ctx),
    whitespace: measureWhitespace(ctx),
    margins: measureMargins(ctx),
    focus: measureFocus(ctx),
    path: measurePath(ctx),
    grid: measureGrid(ctx)
  };
  const dimensions = Object.keys(weights).map((id) => ({
    id,
    name: dimensionName(id, true),
    weight: weights[id],
    score: dims[id] && dims[id].score !== null && dims[id].score !== undefined ? Math.round(dims[id].score) : null,
    measured: (dims[id] && dims[id].measured) || {},
    note: (dims[id] && dims[id].note) || ''
  }));
  // The weighted score only counts dimensions that could actually be measured — a design is not
  // punished for a dimension the analysis could not read.
  const scored = dimensions.filter((d) => d.score !== null);
  const wsum = scored.reduce((s, d) => s + d.weight, 0) || 1;
  const total = Math.round(scored.reduce((s, d) => s + d.score * d.weight, 0) / wsum);
  const priorities = scored
    .map((d) => ({ ...d, loss: Math.round((100 - d.score) * d.weight * 1000) / 1000 }))
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 3);
  return {
    ok: true,
    type,
    goal,
    total,
    measuredDimensions: scored.length,
    unmeasured: dimensions.filter((d) => d.score === null).map((d) => d.id),
    dimensions,
    priorities,
    note: 'الأرقام دي قياس بنسبة لكل بُعد حسب نوع التصميم وهدفه — مش حكم على ذوقك. غيّر النوع أو الهدف وشوف الأوزان بتتغيّر.'
  };
}
