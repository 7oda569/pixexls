// Reference analysis (req. 4) — put a reference picture next to the design and compare what can be
// measured: the palette, its shares, the light bands, temperature and saturation. Every difference
// carries its number and an action that moves the design toward the reference, and the gap is
// measured again afterwards so the person can see whether it actually closed.
import { analyseImage } from './colour-analysis.js';
import { flatten } from './export-engine.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function rgbOf(hex) {
  const c = String(hex || '').replace('#', '');
  return { r: parseInt(c.slice(0, 2), 16), g: parseInt(c.slice(2, 4), 16), b: parseInt(c.slice(4, 6), 16) };
}

// Perceptual-ish distance on the 0..441 RGB scale, reported as a percentage of similarity so the
// number reads the same way everywhere in the panel.
export function colourSimilarity(a, b) {
  const x = rgbOf(a), y = rgbOf(b);
  const d = Math.sqrt((x.r - y.r) ** 2 + (x.g - y.g) ** 2 + (x.b - y.b) ** 2);
  return Math.round((1 - d / 441) * 100);
}

export function analyseReference(canvas) {
  const a = analyseImage(canvas, { paletteSize: 6 });
  if (!a || !a.ok) return { ok: false, reason: a?.reason || 'analysis' };
  return a;
}

// The gap, as numbers, between the design and the reference.
export function compareWithReference(ref, cur) {
  if (!ref?.ok || !cur?.ok) return { ok: false, reason: 'analysis' };
  const palette = ref.palette.slice(0, 4).map((p) => {
    let best = null;
    for (const c of cur.palette) {
      const sim = colourSimilarity(p.hex, c.hex);
      if (!best || sim > best.similarity) best = { hex: c.hex, similarity: sim };
    }
    return { refHex: p.hex, refShare: p.share, nearHex: best?.hex || null, similarity: best?.similarity ?? 0 };
  });
  const weighted = palette.reduce((n, p) => n + p.similarity * p.refShare, 0);
  const totalShare = palette.reduce((n, p) => n + p.refShare, 0) || 1;
  return {
    ok: true,
    palette,
    paletteScore: Math.round(weighted / totalShare),
    lighting: {
      shadows: ref.lighting.shadows - cur.lighting.shadows,
      midtones: ref.lighting.midtones - cur.lighting.midtones,
      highlights: ref.lighting.highlights - cur.lighting.highlights
    },
    temperatureGap: ref.temperature - cur.temperature,
    saturationGap: ref.saturation - cur.saturation,
    ref,
    cur
  };
}

// The artwork layer a correction lands on — never the backdrop that fills the canvas.
export function targetLayer(store) {
  const all = (store.doc?.layers || []).filter((l) => l.visible);
  const area = (store.doc?.width || 0) * (store.doc?.height || 0);
  const covers = (l) => area > 0 && (l.w * l.h) / area >= 0.9;
  const bottom = all[0];
  const art = all.filter((l) => l !== bottom || !covers(l));
  return [...art].reverse().find((l) => (l.type === 'raster' || l.type === 'image') && l.canvas !== undefined) || null;
}

export function applyTemperature(store, gap) {
  const layer = targetLayer(store);
  if (!layer) return { ok: false, reason: 'noLayer' };
  // The temperature scale runs -255..255 and the hue control -180..180, so the gap is scaled down;
  // the panel measures the result and reports the remaining gap instead of promising a match.
  const shift = clamp(Math.round(gap * 0.6), -40, 40);
  if (shift === 0) return { ok: false, reason: 'noGap' };
  const next = { ...(layer.adjust || {}), hue: clamp((layer.adjust?.hue || 0) + shift, -180, 180) };
  store.updateLayer(layer.id, { adjust: next }, { label: 'reference-temperature', coalesce: false });
  return { ok: true, target: layer.name || layer.id, shift };
}

export function applySaturation(store, gap) {
  const layer = targetLayer(store);
  if (!layer) return { ok: false, reason: 'noLayer' };
  const shift = clamp(Math.round(gap * 0.8), -40, 40);
  if (shift === 0) return { ok: false, reason: 'noGap' };
  const next = { ...(layer.adjust || {}), saturation: clamp((layer.adjust?.saturation || 0) + shift, -100, 100) };
  store.updateLayer(layer.id, { adjust: next }, { label: 'reference-saturation', coalesce: false });
  return { ok: true, target: layer.name || layer.id, shift };
}

export function measureCurrent(store) {
  if (!store?.doc) return { ok: false, reason: 'noDoc' };
  return analyseImage(flatten(store.doc, { opaque: false }), { paletteSize: 6 });
}
