// Design tokens (req. 54) — the design's own numbers, turned into a small set of reusable tokens:
// colours from the measured palette, type sizes from the text layers, spacing from the real gaps
// between layers, radii from the shapes. Tokens are saved with the document and can be applied back
// to the layers, or exported as CSS and as design-tokens JSON.
import { analyseImage } from './colour-analysis.js';
import { flatten } from './export-engine.js';

const round = (v) => Math.round(v);

export function extractTokens(store) {
  if (!store?.doc) return { ok: false, reason: 'noDoc' };
  const doc = store.doc;
  const layers = (doc.layers || []).filter((l) => l.visible);

  let colours = [];
  const analysis = analyseImage(flatten(doc, { opaque: false }), { paletteSize: 6 });
  if (analysis && analysis.ok) {
    // A colour that fills under 1% of the design is noise, not a token.
    colours = analysis.palette.filter((p) => p.share >= 1).map((p, i) => ({ name: `color-${i + 1}`, value: p.hex, share: p.share }));
  }

  const type = [...new Set(layers.filter((l) => l.type === 'text').map((l) => round(l.size || 0)).filter((s) => s > 0))]
    .sort((a, b) => a - b)
    .map((s, i) => ({ name: `text-${i + 1}`, value: s }));

  const radius = [...new Set(layers.filter((l) => l.type === 'shape' && (l.radius || 0) > 0).map((l) => round(l.radius)))]
    .sort((a, b) => a - b)
    .map((r, i) => ({ name: `radius-${i + 1}`, value: r }));

  // Spacing is measured, not invented: the gaps between neighbouring layers (sorted by position)
  // and the margins to the canvas edge. The base unit is the smallest real gap in a sensible range,
  // so the scale describes this design instead of a stock 8-point grid nobody used.
  const gaps = [];
  const sorted = [...layers].sort((a, b) => (a.x - b.x) || (a.y - b.y));
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const gap = cur.x - (prev.x + prev.w);
    if (gap > 0) gaps.push(round(gap));
  }
  for (const l of layers) {
    if (l.x > 0) gaps.push(round(l.x));
    const right = doc.width - (l.x + l.w);
    if (right > 0) gaps.push(round(right));
  }
  const usable = gaps.filter((g) => g >= 2 && g <= 120);
  // The base is the largest unit that most of the real gaps actually divide by — a scale that
  // describes this design. The smallest gap alone is often an accident (one 6px seam becomes a
  // 6px "system"); this picks the rhythm the design mostly follows and falls back to that gap.
  // With only a handful of gaps there is no rhythm to read, and a "scale" built from three
  // accidents is worse than saying so: below four gaps the unit is the 8px default and the panel
  // says it is a default, not a measurement.
  let base = 8;
  let baseSource = 'default';
  let bestScore = 0;
  if (usable.length >= 4) {
    for (let candidate = 4; candidate <= 40; candidate += 1) {
      const hits = usable.filter((g) => g % candidate === 0).length;
      const score = hits / usable.length;
      if (score >= 0.7 && (score > bestScore || (score === bestScore && candidate > base))) {
        bestScore = score;
        base = candidate;
        baseSource = 'measured';
      }
    }
  }
  if (baseSource === 'default' && usable.length) base = 8;
  const steps = [...new Set(usable.map((g) => Math.max(1, round(g / base))))].sort((a, b) => a - b);
  const spacing = (steps.length ? steps : [1, 2, 3]).map((n, i) => ({ name: `space-${i + 1}`, value: n * base }));

  const tokens = { base, baseSource, colours, type, spacing, radius, measuredGaps: usable.length };
  return { ok: true, tokens };
}

export function saveTokens(store, tokens) {
  store.doc.tokens = tokens;
  store.commit('design-tokens', { coalesce: false });
  return { ok: true };
}

// Snap the artwork onto the spacing scale. The backdrop is never moved — it is the paper.
export function applySpacing(store, base) {
  const unit = Math.max(1, round(base || 8));
  const all = (store.doc?.layers || []).filter((l) => l.visible);
  const area = (store.doc?.width || 0) * (store.doc?.height || 0);
  const covers = (l) => area > 0 && (l.w * l.h) / area >= 0.9;
  const bottom = all[0];
  const art = all.filter((l) => l !== bottom || !covers(l));
  let moved = 0;
  let total = 0;
  for (const l of art) {
    const nx = Math.round(l.x / unit) * unit;
    const ny = Math.round(l.y / unit) * unit;
    if (nx !== l.x || ny !== l.y) {
      total += Math.abs(nx - l.x) + Math.abs(ny - l.y);
      store.updateLayer(l.id, { x: nx, y: ny }, { label: 'token-spacing', coalesce: false });
      moved += 1;
    }
  }
  return { ok: true, moved, layers: art.length, unit, total };
}

// Bring the text sizes onto the type scale: round each size to the nearest token step.
export function applyType(store, tokens) {
  const sizes = (tokens?.type || []).map((t) => t.value).filter((v) => v > 0);
  const step = sizes.length > 1 ? Math.min(...sizes.slice(1).map((s, i) => s - sizes[i]).filter((d) => d > 0)) : 8;
  const texts = (store.doc?.layers || []).filter((l) => l.type === 'text');
  let changed = 0;
  for (const l of texts) {
    const snapped = Math.max(1, Math.round((l.size || 0) / step) * step);
    if (snapped !== l.size) {
      store.updateLayer(l.id, { size: snapped }, { label: 'token-type', coalesce: false });
      changed += 1;
    }
  }
  return { ok: true, changed, layers: texts.length, step };
}

export function tokensToCss(tokens) {
  if (!tokens) return '';
  const lines = [];
  for (const c of tokens.colours || []) lines.push(`  --${c.name}: ${c.value};`);
  for (const t of tokens.type || []) lines.push(`  --${t.name}: ${t.value}px;`);
  for (const s of tokens.spacing || []) lines.push(`  --${s.name}: ${s.value}px;`);
  for (const r of tokens.radius || []) lines.push(`  --${r.name}: ${r.value}px;`);
  return `:root {\n${lines.join('\n')}\n}`;
}

// design-tokens JSON, the shape design tools import.
export function tokensToJson(tokens) {
  if (!tokens) return '{}';
  const out = {};
  for (const c of tokens.colours || []) out[c.name] = { $type: 'color', $value: c.value };
  for (const t of tokens.type || []) out[t.name] = { $type: 'dimension', $value: `${t.value}px` };
  for (const s of tokens.spacing || []) out[s.name] = { $type: 'dimension', $value: `${s.value}px` };
  for (const r of tokens.radius || []) out[r.name] = { $type: 'dimension', $value: `${r.value}px` };
  return JSON.stringify(out, null, 2);
}
