// Text styles: save the typography of one text layer and put it on another. Local only, like the
// palette — no account, no server.
const KEY = 'pixexls.textStyles.v1';
export const MAX_STYLES = 12;

// The fields that make a style. Content and position are deliberately left out: a style is
// typography, not a copy of the layer.
export const STYLE_FIELDS = [
  'font', 'size', 'color', 'align', 'direction', 'lineHeight', 'letterSpacing',
  'verticalAlign', 'bold', 'italic', 'underline', 'stroke', 'strokeWidth', 'shadow'
];

const clampNum = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export function styleFromLayer(layer) {
  const out = {};
  for (const key of STYLE_FIELDS) {
    if (layer && layer[key] !== undefined && layer[key] !== null) out[key] = layer[key];
  }
  return out;
}

export function readStyles() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((s) => s && typeof s === 'object' && s.name && s.style && typeof s.style === 'object')
      .slice(0, MAX_STYLES)
      .map((s) => ({ id: String(s.id || `style-${s.name}`), name: String(s.name).slice(0, 40), style: s.style }));
  } catch {
    return [];
  }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_STYLES))); } catch { /* private mode */ }
  return list.slice(0, MAX_STYLES);
}

export function saveStyle(name, layer) {
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) return { ok: false, reason: 'noName' };
  const style = styleFromLayer(layer);
  if (!Object.keys(style).length) return { ok: false, reason: 'emptyStyle' };
  const list = readStyles();
  const id = `style-${clean.replace(/\s+/g, '-')}`;
  const at = list.findIndex((s) => s.id === id);
  const entry = { id, name: clean, style };
  if (at >= 0) list[at] = entry; else list.unshift(entry);
  write(list);
  return { ok: true, id, name: clean, count: Math.min(list.length, MAX_STYLES), replaced: at >= 0 };
}

// Replace all styles (settings import / link). Returns how many were kept.
export function setStyles(list) {
  const clean = (Array.isArray(list) ? list : [])
    .filter((s) => s && typeof s === 'object' && s.name && s.style && typeof s.style === 'object')
    .slice(0, MAX_STYLES)
    .map((s) => ({ id: String(s.id || `style-${s.name}`), name: String(s.name).slice(0, 40), style: s.style }));
  write(clean);
  return clean.length;
}

export function removeStyle(id) {
  const list = readStyles();
  const next = list.filter((s) => s.id !== id);
  if (next.length === list.length) return { ok: false, reason: 'notFound' };
  write(next);
  return { ok: true, count: next.length };
}

export function clearStyles() {
  const had = readStyles().length;
  write([]);
  return { ok: true, removed: had };
}

// The patch a layer takes: only fields that are actually in the style, and numbers kept in range.
export function stylePatch(style) {
  const src = style || {};
  const patch = {};
  for (const key of STYLE_FIELDS) {
    if (src[key] === undefined || src[key] === null) continue;
    if (key === 'size') patch.size = clampNum(src.size, 6, 400, 72);
    else if (key === 'lineHeight') patch.lineHeight = clampNum(src.lineHeight, 0.8, 3, 1.2);
    else if (key === 'letterSpacing') patch.letterSpacing = clampNum(src.letterSpacing, -20, 100, 0);
    else if (key === 'strokeWidth') patch.strokeWidth = clampNum(src.strokeWidth, 0, 40, 0);
    else if (typeof src[key] === 'string') patch[key] = String(src[key]).slice(0, 80);
    else patch[key] = src[key];
  }
  return patch;
}
