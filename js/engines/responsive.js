// Responsive breakpoints (req. 53) — a design can carry a layout per width. Overrides live on each
// layer (`layer.responsive[bpId]`), a breakpoint preview renders a derived document so the real one
// is never touched, and the audit reports which layers actually overflow the width, with numbers.
import { flatten } from './export-engine.js';

export const DEFAULT_BREAKPOINTS = [
  { id: 'mobile', nameAr: 'موبايل', nameEn: 'Mobile', width: 390 },
  { id: 'tablet', nameAr: 'تابلت', nameEn: 'Tablet', width: 768 },
  { id: 'desktop', nameAr: 'ديسكتوب', nameEn: 'Desktop', width: 1280 }
];

export function ensureBreakpoints(doc) {
  if (!doc) return [];
  if (!Array.isArray(doc.breakpoints) || !doc.breakpoints.length) doc.breakpoints = DEFAULT_BREAKPOINTS.map((b) => ({ ...b }));
  return doc.breakpoints;
}

// The bottom layer that fills the canvas is the paper, not artwork: it never counts as overflowing
// and it is never scaled (scaling it would leave a gap at the edge of every other width).
function backdropOf(doc) {
  const layers = (doc?.layers || []).filter((l) => l.visible !== false);
  const area = (doc?.width || 0) * (doc?.height || 0);
  const bottom = layers[0];
  if (!bottom || !area) return null;
  return (bottom.w * bottom.h) / area >= 0.9 ? bottom : null;
}

const geo = (l) => ({ x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h), size: l.size ? Math.round(l.size) : undefined, visible: l.visible !== false });

// The document as it would look at a breakpoint: same layers, the breakpoint's overrides applied.
export function deriveDoc(doc, bpId) {
  if (!doc) return null;
  const layers = (doc.layers || []).map((l) => {
    const o = l.responsive?.[bpId];
    if (!o) return l;
    const out = { ...l, x: o.x, y: o.y, w: o.w, h: o.h, visible: o.visible !== false };
    if (o.size && l.type === 'text') out.size = o.size;
    return out;
  });
  const bp = (doc.breakpoints || []).find((b) => b.id === bpId);
  const width = bp ? bp.width : doc.width;
  return { ...doc, width, layers };
}

export function renderBreakpoint(doc, bpId, { scale = 0.35 } = {}) {
  const derived = deriveDoc(doc, bpId);
  if (!derived) return { ok: false, reason: 'noDoc' };
  const canvas = flatten(derived, { opaque: false, scale });
  return { ok: true, canvas, width: derived.width, height: derived.height };
}

// Save the current geometry as this breakpoint's layout — the real "remember this width" action.
export function captureOverride(store, bpId) {
  if (!store?.doc) return { ok: false, reason: 'noDoc' };
  const layers = (store.doc.layers || []).filter((l) => l.visible);
  const overrides = {};
  for (const l of layers) overrides[l.id] = geo(l);
  for (const [id, g] of Object.entries(overrides)) {
    const layer = (store.doc.layers || []).find((l) => l.id === id);
    if (!layer) continue;
    layer.responsive = { ...(layer.responsive || {}), [bpId]: g };
  }
  store.commit('responsive-capture', { coalesce: false });
  return { ok: true, layers: layers.length };
}

// Scale the artwork from the document width to the breakpoint width. The backdrop is left alone —
// it is the paper, and scaling it would leave a gap at the edge of every other width.
export function autoRefit(store, bpId) {
  if (!store?.doc) return { ok: false, reason: 'noDoc' };
  const bp = (ensureBreakpoints(store.doc) || []).find((b) => b.id === bpId);
  if (!bp) return { ok: false, reason: 'noBreakpoint' };
  const base = store.doc.width;
  if (!base || !bp.width) return { ok: false, reason: 'noWidth' };
  const k = bp.width / base;
  const all = (store.doc.layers || []).filter((l) => l.visible);
  const paper = backdropOf(store.doc);
  let changed = 0;
  let clamped = 0;
  for (const l of all) {
    if (l === paper) continue;
    // Scale, then pull the layer back inside the width — a fit that still hangs over the edge is
    // not a fit, and the panel would be promising something it did not do.
    let w = Math.max(1, Math.round(l.w * k));
    if (w > bp.width) w = bp.width;
    let x = Math.round(l.x * k);
    if (x + w > bp.width) { x = Math.max(0, bp.width - w); clamped += 1; }
    if (x < 0) { x = 0; clamped += 1; }
    const next = {
      x,
      y: Math.round(l.y * k),
      w,
      h: Math.max(1, Math.round(l.h * k)),
      visible: l.visible !== false
    };
    if (l.type === 'text' && l.size) next.size = Math.max(6, Math.round(l.size * k));
    l.responsive = { ...(l.responsive || {}), [bpId]: next };
    changed += 1;
  }
  store.commit('responsive-refit', { coalesce: false });
  return { ok: true, changed, clamped, scale: Math.round(k * 1000) / 1000, width: bp.width };
}

// What actually breaks at this width: layers past the edge, or too small to read.
export function auditBreakpoint(doc, bpId) {
  const derived = deriveDoc(doc, bpId);
  if (!derived) return { ok: false, reason: 'noDoc' };
  const overflow = [];
  const tiny = [];
  const paper = backdropOf(derived);
  for (const l of derived.layers || []) {
    if (l.visible === false) continue;
    if (l === paper) continue;
    if (l.x < 0 || l.x + l.w > derived.width) {
      overflow.push({ id: l.id, name: l.name, x: Math.round(l.x), w: Math.round(l.w), over: Math.round(Math.max(0, l.x + l.w - derived.width, -l.x)) });
    }
    if (l.type === 'text' && (l.size || 0) < 12) tiny.push({ id: l.id, name: l.name, size: Math.round(l.size) });
  }
  return { ok: true, width: derived.width, overflow, tiny, layers: (derived.layers || []).length };
}

export function addBreakpoint(doc, width, name) {
  const list = ensureBreakpoints(doc);
  const w = Math.round(Number(width));
  if (!w || w < 200 || w > 5000) return { ok: false, reason: 'badWidth' };
  if (list.some((b) => b.width === w)) return { ok: false, reason: 'exists', width: w };
  const bp = { id: `bp-${w}`, nameAr: name || `${w}px`, nameEn: name || `${w}px`, width: w };
  list.push(bp);
  list.sort((a, b) => a.width - b.width);
  return { ok: true, breakpoint: bp };
}
