// The user's own palette: colours kept between sessions, so the swatches panel is not a fixed
// stock list. Local only — same storage the editor already uses, no account.
const KEY = 'pixexls.palette.v1';
export const MAX_SWATCHES = 24;

const norm = (hex) => {
  const s = String(hex || '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(s)) return null;
  return s;
};

export function readPalette() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const c of raw) {
      const v = norm(c);
      if (v && !seen.has(v)) { seen.add(v); out.push(v); }
      if (out.length >= MAX_SWATCHES) break;
    }
    return out;
  } catch {
    return [];
  }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: this session only */ }
  return list;
}

// Returns { ok, reason } so the panel can say why nothing happened.
export function addSwatch(hex) {
  const value = norm(hex);
  if (!value) return { ok: false, reason: 'badColor' };
  const list = readPalette();
  if (list.includes(value)) return { ok: false, reason: 'alreadyThere', color: value };
  if (list.length >= MAX_SWATCHES) return { ok: false, reason: 'full', max: MAX_SWATCHES };
  write([value, ...list]);
  return { ok: true, color: value, count: list.length + 1 };
}

// Replace the palette wholesale (settings import / link). Returns how many were kept.
export function setPalette(list) {
  const seen = new Set();
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const v = norm(c);
    if (v && !seen.has(v)) { seen.add(v); out.push(v); }
    if (out.length >= MAX_SWATCHES) break;
  }
  write(out);
  return out.length;
}

export function removeSwatch(hex) {
  const value = norm(hex);
  if (!value) return { ok: false, reason: 'badColor' };
  const list = readPalette();
  if (!list.includes(value)) return { ok: false, reason: 'notFound' };
  write(list.filter((c) => c !== value));
  return { ok: true, color: value };
}

export function clearPalette() {
  const had = readPalette().length;
  write([]);
  return { ok: true, removed: had };
}

// Colours the design already uses: layer fills and text colours, most frequent first. Pure — the
// panel decides what to do with them.
export function designColors(doc, limit = 12) {
  const counts = new Map();
  const bump = (value) => {
    const v = norm(value);
    if (!v) return;
    counts.set(v, (counts.get(v) || 0) + 1);
  };
  if (doc && doc.backgroundColor && doc.background !== 'transparent') bump(doc.backgroundColor);
  for (const layer of (doc && doc.layers) || []) {
    if (layer.visible === false) continue;
    bump(layer.fill);
    bump(layer.color);
    bump(layer.stroke);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([hex, count]) => ({ hex, count }));
}
