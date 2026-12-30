// Design metrics — the eight numbers item 1 asks for, measured rather than judged. Pure functions
// over layer geometry and (optionally) the pixels under each text layer. No DOM, no network.
//
// Every metric returns { id, label, value, unit, status, detail }. `status` is 'ok' | 'warn' | 'info':
// 'info' means the number is a description, not a fault (empty space, deliberate asymmetry).
// The thresholds below are written down so the verdict can be argued with, not just believed.

export const METRICS_VERSION = 1;

// ---------- colour helpers (kept local so this module has no imports) ----------
export function parseColor(c) {
  if (!c) return null;
  const s = String(c).trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    if (h.length === 6 || h.length === 8) {
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
        h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    return null;
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length >= 3) return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}

export function relLuminance(rgb) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}

export function contrastRatio(a, b) {
  const la = relLuminance(a), lb = relLuminance(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

// ---------- geometry helpers ----------
const box = (l) => ({ x: Number(l.x) || 0, y: Number(l.y) || 0, w: Number(l.w) || 0, h: Number(l.h) || 0 });
const area = (b) => Math.max(0, b.w) * Math.max(0, b.h);
const r2 = (n) => Math.round(n * 100) / 100;

function unionArea(boxes) {
  // Sweep over x events — exact union area without a bitmap, so it is cheap and deterministic.
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.x + b.w]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (x1 <= x0) continue;
    const spans = boxes.filter((b) => b.x <= x0 && b.x + b.w >= x1)
      .map((b) => [b.y, b.y + b.h]).sort((a, b) => a[0] - b[0]);
    let h = 0, cur = null;
    for (const [y0, y1] of spans) {
      if (!cur) { cur = [y0, y1]; continue; }
      if (y0 <= cur[1]) cur[1] = Math.max(cur[1], y1);
      else { h += cur[1] - cur[0]; cur = [y0, y1]; }
    }
    if (cur) h += cur[1] - cur[0];
    total += h * (x1 - x0);
  }
  return total;
}

const visible = (doc) => (doc.layers || []).filter((l) => l.visible !== false && l.w > 0 && l.h > 0);
const texts = (doc) => visible(doc).filter((l) => l.type === 'text' && (l.text || '').trim());

// What sits behind a text layer when no pixel sampler is supplied: the topmost opaque layer under it,
// else the document background. A guess, and it says so (`sure: false`) so the report can too.
function backdropFor(layer, doc) {
  const b = box(layer);
  const idx = (doc.layers || []).indexOf(layer);
  const under = (doc.layers || []).slice(0, idx).filter((l) => {
    if (l.visible === false) return false;
    const o = box(l);
    return o.x <= b.x && o.y <= b.y && o.x + o.w >= b.x + b.w && o.y + o.h >= b.y + b.h;
  });
  for (let i = under.length - 1; i >= 0; i--) {
    const c = parseColor(under[i].fill || under[i].color);
    if (c && c[3] > 0.6) return { rgb: c, sure: true, from: under[i].id };
  }
  return { rgb: parseColor(doc.background || '#ffffff') || [255, 255, 255, 1], sure: false, from: 'document' };
}

// ---------- the eight metrics ----------

// 1. Hierarchy — how many type steps, and how far apart the largest and smallest are.
function hierarchyMetric(doc) {
  const sizes = texts(doc).map((l) => Number(l.size) || 0).filter((n) => n > 0).sort((a, b) => b - a);
  if (!sizes.length) return { id: 'hierarchy', status: 'info', value: null, unit: 'steps', detail: 'مفيش طبقات نص' };
  const steps = [...new Set(sizes.map((s) => Math.round(s)))];
  const ratio = sizes[0] / sizes[sizes.length - 1];
  const flat = steps.length < 2;
  return {
    id: 'hierarchy',
    label: 'التسلسل (هرمية العناوين)',
    value: steps.length,
    unit: 'مقاسات مختلفة',
    extra: { largest: sizes[0], smallest: sizes[sizes.length - 1], ratio: r2(ratio) },
    status: flat ? 'warn' : 'ok',
    detail: flat
      ? `كل النصوص بمقاس واحد (${sizes[0]}px) — مفيش عنوان بيفرق عن المتن`
      : `${steps.length} مقاسات · الأكبر ${sizes[0]}px والأصغر ${sizes[sizes.length - 1]}px (فرق ${r2(ratio)}×)`
  };
}

// 2. Contrast — each text layer's colour against what is actually under it.
function contrastMetric(doc, sampleUnder) {
  const list = [];
  for (const t of texts(doc)) {
    const fg = parseColor(t.fill || t.color || '#000000');
    if (!fg) continue;
    let bg = null, sure = false;
    if (typeof sampleUnder === 'function') {
      try {
        const s = sampleUnder(t);
        if (s && s.length >= 3) { bg = s; sure = true; }
      } catch { bg = null; }
    }
    if (!bg) { const bd = backdropFor(t, doc); bg = bd.rgb; sure = bd.sure; }
    const ratio = contrastRatio(fg, bg);
    const size = Number(t.size) || 16;
    const large = size >= 24;
    const need = large ? 3 : 4.5;
    list.push({ id: t.id, ratio, need, size, sure, pass: ratio >= need });
  }
  const bad = list.filter((x) => !x.pass);
  return {
    id: 'contrast',
    label: 'التباين مع اللي تحت النص',
    value: list.length ? r2(Math.min(...list.map((x) => x.ratio))) : null,
    unit: 'أقل نسبة',
    extra: { checked: list.length, failing: bad.length, measured: list.filter((x) => x.sure).length },
    status: bad.length ? 'warn' : (list.length ? 'ok' : 'info'),
    detail: !list.length ? 'مفيش نصوص'
      : bad.length
        ? `${bad.length} من ${list.length} نص تحت الحد (${bad.map((b) => r2(b.ratio) + ':' + b.need).join(' · ')})`
        : `كل النصوص ${list.length} فوق الحد — أقل نسبة ${r2(Math.min(...list.map((x) => x.ratio)))}:1`
  };
}

// 3. Margins — nearest content edge to each document edge, as a share of the short side.
function marginMetric(doc) {
  const layers = visible(doc);
  if (!layers.length) return { id: 'margins', status: 'info', value: null, unit: '%', detail: 'مفيش محتوى' };
  const W = Number(doc.width) || 0, H = Number(doc.height) || 0;
  if (!W || !H) return { id: 'margins', status: 'info', value: null, unit: '%', detail: 'مقاس المستند مش معروف' };
  let left = Infinity, top = Infinity, right = Infinity, bottom = Infinity;
  for (const l of layers) {
    const b = box(l);
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.min(right, W - (b.x + b.w));
    bottom = Math.min(bottom, H - (b.y + b.h));
  }
  const short = Math.min(W, H);
  const minPx = Math.min(left, top, right, bottom);
  const pct = (minPx / short) * 100;
  return {
    id: 'margins',
    label: 'الهوامش',
    value: r2(pct),
    unit: '% من الضلع الأقصر',
    extra: { px: { left: r2(left), top: r2(top), right: r2(right), bottom: r2(bottom) } },
    status: pct < 2 ? 'warn' : 'ok',
    detail: pct < 2
      ? `أقرب عنصر على ${r2(minPx)}px من الحافة (${r2(pct)}%) — التصميم لازق في الحد`
      : `أقرب عنصر على ${r2(minPx)}px (${r2(pct)}%) · يسار ${r2(left)} · فوق ${r2(top)} · يمين ${r2(right)} · تحت ${r2(bottom)}`
  };
}

// 4. Alignment axes — edges and centres that several layers share.
function alignmentMetric(doc) {
  const layers = visible(doc);
  if (layers.length < 2) return { id: 'alignment', status: 'info', value: null, unit: 'محاور', detail: 'محتاج طبقتين على الأقل' };
  const W = Number(doc.width) || 1000;
  const tol = Math.max(2, W * 0.005);
  const axisFor = (vals) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const groups = [];
    for (const v of sorted) {
      const g = groups.find((x) => Math.abs(x.value - v) <= tol);
      if (g) { g.members++; g.value = (g.value * (g.members - 1) + v) / g.members; }
      else groups.push({ value: v, members: 1 });
    }
    return groups.filter((g) => g.members >= 2);
  };
  const xs = [], ys = [];
  for (const l of layers) {
    const b = box(l);
    xs.push(b.x, b.x + b.w / 2, b.x + b.w);
    ys.push(b.y, b.y + b.h / 2, b.y + b.h);
  }
  const ax = axisFor(xs), ay = axisFor(ys);
  // A layer is "stray" when none of its three x values or three y values lands on a shared axis.
  let stray = 0;
  for (const l of layers) {
    const b = box(l);
    const onX = [b.x, b.x + b.w / 2, b.x + b.w].some((v) => ax.some((g) => Math.abs(g.value - v) <= tol));
    const onY = [b.y, b.y + b.h / 2, b.y + b.h].some((v) => ay.some((g) => Math.abs(g.value - v) <= tol));
    if (!onX && !onY) stray++;
  }
  const share = stray / layers.length;
  return {
    id: 'alignment',
    label: 'محاور المحاذاة',
    value: ax.length + ay.length,
    unit: 'محور مشترك',
    extra: { x: ax.length, y: ay.length, stray, layers: layers.length, tolerance: r2(tol) },
    status: share > 0.5 ? 'warn' : 'ok',
    detail: share > 0.5
      ? `${stray} من ${layers.length} عنصر مش على أي محور مشترك (تفاوت ${r2(tol)}px)`
      : `${ax.length} محور رأسي و${ay.length} أفقي · ${stray} عنصر شارد من ${layers.length}`
  };
}

// 5. Spacing — the gaps between neighbours along the reading direction, and how even they are.
function spacingMetric(doc) {
  const layers = visible(doc).slice().sort((a, b) => (box(a).y - box(b).y) || (box(a).x - box(b).x));
  if (layers.length < 3) return { id: 'spacing', status: 'info', value: null, unit: 'px', detail: 'محتاج ٣ عناصر على الأقل' };
  const gaps = [];
  for (let i = 1; i < layers.length; i++) {
    const a = box(layers[i - 1]), b = box(layers[i]);
    const dy = b.y - (a.y + a.h);
    if (dy >= 0) gaps.push(dy);            // stacked below: the vertical gap is the readable one
    else gaps.push(Math.abs(b.x - (a.x + a.w))); // side by side: use the horizontal gap
  }
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length);
  const cv = mean > 0 ? sd / mean : 0;
  const min = Math.min(...gaps), max = Math.max(...gaps);
  return {
    id: 'spacing',
    label: 'المسافات بين العناصر',
    value: r2(cv),
    unit: 'معامل التشتت',
    extra: { min: r2(min), max: r2(max), mean: r2(mean), gaps: gaps.map(r2) },
    status: cv > 0.6 ? 'warn' : 'ok',
    detail: cv > 0.6
      ? `المسافات مش منظمة: من ${r2(min)}px لـ${r2(max)}px (تشتت ${r2(cv)})`
      : `المسافات قريبة من بعضها: متوسط ${r2(mean)}px · من ${r2(min)} لـ${r2(max)} (تشتت ${r2(cv)})`
  };
}

// 6. Balance — where the visual weight sits against the centre.
function balanceMetric(doc) {
  const layers = visible(doc);
  const W = Number(doc.width) || 0, H = Number(doc.height) || 0;
  if (!layers.length || !W || !H) return { id: 'balance', status: 'info', value: null, unit: '%', detail: 'مش كفاية بيانات' };
  let wx = 0, wy = 0, wsum = 0;
  for (const l of layers) {
    const b = box(l), a = area(b);
    wx += (b.x + b.w / 2) * a; wy += (b.y + b.h / 2) * a; wsum += a;
  }
  const cx = wx / wsum, cy = wy / wsum;
  const offX = ((cx - W / 2) / (W / 2)) * 100;
  const offY = ((cy - H / 2) / (H / 2)) * 100;
  const worst = Math.max(Math.abs(offX), Math.abs(offY));
  return {
    id: 'balance',
    label: 'الاتزان البصري',
    value: r2(worst),
    unit: '% إزاحة عن المركز',
    extra: { x: r2(offX), y: r2(offY), centre: { x: r2(cx), y: r2(cy) } },
    // Deliberate asymmetry is a style choice, so this only warns when it is extreme.
    status: worst > 35 ? 'warn' : 'ok',
    detail: `مركز الثقل على (${r2(cx)}, ${r2(cy)}) من (${r2(W / 2)}, ${r2(H / 2)}) — إزاحة ${r2(offX)}% أفقي و${r2(offY)}% رأسي`
  };
}

// 7. Density — how much of the sheet the content covers.
function densityMetric(doc) {
  const layers = visible(doc);
  const W = Number(doc.width) || 0, H = Number(doc.height) || 0;
  if (!W || !H) return { id: 'density', status: 'info', value: null, unit: '%', detail: 'مقاس المستند مش معروف' };
  const covered = unionArea(layers.map(box));
  const pct = (covered / (W * H)) * 100;
  return {
    id: 'density',
    label: 'الكثافة (تغطية المساحة)',
    value: r2(pct),
    unit: '% من المساحة',
    extra: { layers: layers.length },
    status: pct > 85 ? 'warn' : (pct < 2 && layers.length > 0 ? 'warn' : 'ok'),
    detail: pct > 85 ? `المحتوى واخد ${r2(pct)}% — مفيش تنفس`
      : pct < 2 ? `المحتوى واخد ${r2(pct)}% بس — الصفحة شبه فاضية`
        : `المحتوى واخد ${r2(pct)}% من المساحة`
  };
}

// 8. Typography — sizes, units and whether they sit on a grid.
function typographyMetric(doc) {
  const list = texts(doc);
  if (!list.length) return { id: 'typography', status: 'info', value: null, unit: 'px', detail: 'مفيش نصوص' };
  const sizes = list.map((l) => Number(l.size) || 0).filter((n) => n > 0);
  const min = Math.min(...sizes);
  const offGrid = sizes.filter((s) => Math.round(s) % 4 !== 0).length;
  const families = [...new Set(list.map((l) => l.font || 'default'))];
  const tiny = sizes.filter((s) => s < 10).length;
  const status = tiny > 0 || offGrid > Math.ceil(sizes.length * 0.5) ? 'warn' : 'ok';
  return {
    id: 'typography',
    label: 'التايبوغرافي',
    value: r2(min),
    unit: 'px أصغر مقاس',
    extra: { minPt: r2(min * 0.75), families: families.length, offGrid, count: sizes.length },
    status,
    detail: tiny
      ? `${tiny} نص أصغر من 10px (أصغر ${r2(min)}px = ${r2(min * 0.75)}pt)`
      : `أصغر مقاس ${r2(min)}px = ${r2(min * 0.75)}pt · ${families.length} خط · ${offGrid} من ${sizes.length} مش على شبكة ٤px`
  };
}

export const METRIC_IDS = ['hierarchy', 'contrast', 'margins', 'alignment', 'spacing', 'balance', 'density', 'typography'];

// measureDesign — the whole report. `sampleUnder(layer)` is optional: when the caller has the canvas
// pixels it should pass a sampler, because a contrast number computed from guessed colours is weaker.
export function measureDesign(doc, { sampleUnder = null } = {}) {
  if (!doc) return { version: METRICS_VERSION, metrics: [], warnings: 0, verdict: 'none', source: 'none' };
  const metrics = [
    hierarchyMetric(doc),
    contrastMetric(doc, sampleUnder),
    marginMetric(doc),
    alignmentMetric(doc),
    spacingMetric(doc),
    balanceMetric(doc),
    densityMetric(doc),
    typographyMetric(doc)
  ];
  const warnings = metrics.filter((m) => m.status === 'warn');
  const verdict = warnings.length === 0 ? 'ok' : warnings.length <= 2 ? 'minor' : 'major';
  return {
    version: METRICS_VERSION,
    source: 'layers',
    doc: { width: doc.width, height: doc.height, layers: (doc.layers || []).length },
    metrics,
    warnings: warnings.length,
    verdict,
    warningIds: warnings.map((m) => m.id)
  };
}

// The flat-image path: same eight metrics, but the boxes come from OCR lines instead of layers.
// `boxes` is [{ x, y, w, h, size }] in image pixels. Contrast is measured from the image itself
// through `sampleUnder`, so a flat PNG gets real numbers rather than a guess.
export function measureFlat({ width, height, boxes, sampleUnder = null, background = '#ffffff' }) {
  const layers = (boxes || []).map((b, i) => ({
    id: b.id || `ocr-${i}`, type: 'text', x: b.x, y: b.y, w: b.w, h: b.h,
    size: b.size || Math.max(8, Math.round(b.h * 0.7)), text: b.text || ' ', fill: b.color || '#000000'
  }));
  const doc = { width, height, background, layers };
  const res = measureDesign(doc, { sampleUnder });
  return { ...res, source: 'image', boxes: layers.length };
}

// OCR words → lines. Words are grouped when their vertical spans overlap by more than half of the
// shorter one; each line's box is the union, so the measurement uses the line as the design unit.
export function lineBoxes(words, { minConfidence = 40 } = {}) {
  const list = (words || [])
    .filter((w) => w && w.bbox && w.text && (w.confidence == null || w.confidence >= minConfidence))
    .map((w) => ({
      text: String(w.text).trim(),
      x: Number(w.bbox.x0) || 0, y: Number(w.bbox.y0) || 0,
      x1: Number(w.bbox.x1) || 0, y1: Number(w.bbox.y1) || 0,
      confidence: w.confidence
    }))
    .filter((w) => w.x1 > w.x && w.y1 > w.y)
    .sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const lines = [];
  for (const w of list) {
    const h = w.y1 - w.y;
    const line = lines.find((l) => {
      const overlap = Math.min(l.y1, w.y1) - Math.max(l.y, w.y);
      return overlap > 0.5 * Math.min(l.y1 - l.y, h);
    });
    if (line) {
      line.x = Math.min(line.x, w.x); line.y = Math.min(line.y, w.y);
      line.x1 = Math.max(line.x1, w.x1); line.y1 = Math.max(line.y1, w.y1);
      line.words.push(w);
    } else {
      lines.push({ x: w.x, y: w.y, x1: w.x1, y1: w.y1, words: [w] });
    }
  }
  return lines.map((l, i) => ({
    id: `line-${i}`,
    // Arabic lines read right to left, so the visual order is reversed before display.
    text: l.words.slice().sort((a, b) => b.x - a.x).map((w) => w.text).join(' '),
    x: l.x, y: l.y, w: l.x1 - l.x, h: l.y1 - l.y,
    size: Math.round((l.y1 - l.y) * 0.72)
  }));
}

export function reportLines(report) {
  const ar = { ok: 'سليم', minor: 'ملاحظات بسيطة', major: 'مشاكل واضحة', none: 'مفيش قياس' };
  const out = [`النتيجة: ${ar[report.verdict] || report.verdict} · ${report.warnings} تحذير من ${report.metrics.length} مقياس`];
  for (const m of report.metrics) {
    out.push(`${m.status === 'warn' ? '⚠' : m.status === 'ok' ? '✓' : '·'} ${m.label}: ${m.detail}`);
  }
  return out.join('\n');
}
