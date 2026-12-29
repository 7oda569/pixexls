// Layer effect presets: shadow / stroke / glow saved as one style and put on another layer.
// Three come with the app so the row is useful before you save anything.
const KEY = 'pixexls.effectPresets.v1';
export const MAX_PRESETS = 10;

const num = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};
const hex = (v, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : fallback);

// Built in, so the presets row is not empty on a fresh browser.
export const BUILTIN_PRESETS = [
  {
    id: 'builtin-soft-shadow',
    name: 'ظل ناعم',
    builtin: true,
    effects: { shadow: { on: true, color: '#000000', blur: 24, dx: 0, dy: 12, opacity: 0.45 } }
  },
  {
    id: 'builtin-white-outline',
    name: 'حدود بيضاء رقيقة',
    builtin: true,
    effects: { stroke: { on: true, color: '#ffffff', width: 4 } }
  },
  {
    id: 'builtin-warm-glow',
    name: 'توهج دافئ',
    builtin: true,
    effects: { glow: { on: true, color: '#e8b464', blur: 26, opacity: 0.7 } }
  }
];

// Keep only the fields the engine reads, with sane ranges, so a hand-edited file cannot break a layer.
export function sanitizeEffects(source) {
  const src = source || {};
  const out = {};
  if (src.shadow) {
    out.shadow = {
      on: !!src.shadow.on,
      color: hex(src.shadow.color, '#000000'),
      blur: Math.round(num(src.shadow.blur, 0, 80, 18)),
      dx: Math.round(num(src.shadow.dx, -80, 80, 0)),
      dy: Math.round(num(src.shadow.dy, -80, 80, 12)),
      opacity: num(src.shadow.opacity, 0, 1, 0.55)
    };
  }
  if (src.stroke) {
    out.stroke = {
      on: !!src.stroke.on,
      color: hex(src.stroke.color, '#ffffff'),
      width: Math.round(num(src.stroke.width, 1, 40, 6))
    };
  }
  if (src.glow) {
    out.glow = {
      on: !!src.glow.on,
      color: hex(src.glow.color, '#e8b464'),
      blur: Math.round(num(src.glow.blur, 0, 80, 22)),
      opacity: num(src.glow.opacity, 0, 1, 0.8)
    };
  }
  return out;
}

export function effectsFromLayer(layer) {
  return sanitizeEffects(layer && layer.effects);
}

export function readPresets() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => p && typeof p === 'object' && p.name && p.effects)
      .slice(0, MAX_PRESETS)
      .map((p) => ({ id: String(p.id || `preset-${p.name}`), name: String(p.name).slice(0, 40), effects: sanitizeEffects(p.effects) }));
  } catch {
    return [];
  }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_PRESETS))); } catch { /* private mode */ }
  return list.slice(0, MAX_PRESETS);
}

export function savePreset(name, layer) {
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) return { ok: false, reason: 'noName' };
  const effects = effectsFromLayer(layer);
  if (!Object.keys(effects).length) return { ok: false, reason: 'noEffects' };
  const list = readPresets();
  const id = `preset-${clean.replace(/\s+/g, '-')}`;
  const at = list.findIndex((p) => p.id === id);
  const entry = { id, name: clean, effects };
  if (at >= 0) list[at] = entry; else list.unshift(entry);
  write(list);
  return { ok: true, id, name: clean, count: Math.min(list.length, MAX_PRESETS), replaced: at >= 0 };
}

// Replace all saved presets (settings import / link). Built-ins are code, not storage.
export function setPresets(list) {
  const clean = (Array.isArray(list) ? list : [])
    .filter((p) => p && typeof p === 'object' && p.name && p.effects)
    .slice(0, MAX_PRESETS)
    .map((p) => ({ id: String(p.id || `preset-${p.name}`), name: String(p.name).slice(0, 40), effects: sanitizeEffects(p.effects) }));
  write(clean);
  return clean.length;
}

export function removePreset(id) {
  const list = readPresets();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return { ok: false, reason: 'notFound' };
  write(next);
  return { ok: true, count: next.length };
}

export function allPresets() {
  return [...BUILTIN_PRESETS, ...readPresets()];
}

export function findPreset(id) {
  return allPresets().find((p) => p.id === id) || null;
}

// Applying a preset replaces the three effect blocks it names and leaves the rest of the layer alone.
export function presetPatch(preset) {
  const effects = sanitizeEffects(preset && preset.effects);
  return Object.keys(effects).length ? { effects } : null;
}
