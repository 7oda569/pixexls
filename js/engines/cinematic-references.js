// Cinematic references (the cinematic studio, part 1): a place to keep the pictures a person brings in,
// each with the ROLE it plays. The point is that nothing is copied by default — a reference is told
// what it is for ("this is the lighting, that is the costume"), and the rest of the studio reads those
// roles. A file with no role is a file nobody has decided about yet, and it says so.
//
// Stored on the device only (localStorage), no server, no account, no key. Images are kept as data URLs
// with a hard budget: past it the oldest reference is not silently dropped — the add is refused with the
// number, so a picture never disappears without the person knowing.

export const ROLES = [
  { id: 'character', ar: 'شخصية', en: 'Character' },
  { id: 'face', ar: 'وش / هوية', en: 'Face / identity' },
  { id: 'costume', ar: 'زي', en: 'Costume' },
  { id: 'background', ar: 'خلفية', en: 'Background' },
  { id: 'lighting', ar: 'إضاءة', en: 'Lighting' },
  { id: 'color', ar: 'لون', en: 'Colour' },
  { id: 'composition', ar: 'تكوين', en: 'Composition' },
  { id: 'typography', ar: 'تايبوغرافي', en: 'Typography' },
  { id: 'style', ar: 'ستايل', en: 'Style' }
];

const KEY = 'pixexls.cinematic.refs.v1';
const BUDGET_BYTES = 6 * 1024 * 1024; // the whole set, not per picture

const listeners = new Set();
let state = null;

function storage() {
  try { return window.localStorage; } catch { return null; }
}

function load() {
  if (state) return state;
  const s = storage();
  let items = [];
  if (s) {
    try {
      const raw = s.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.items)) items = parsed.items.filter((r) => r && r.id && r.src);
    } catch { items = []; }
  }
  state = { items };
  return state;
}

function persist() {
  const s = storage();
  if (!s) return { ok: false, reason: 'noStorage' };
  try {
    s.setItem(KEY, JSON.stringify({ items: load().items }));
    return { ok: true };
  } catch {
    // Quota: say it rather than losing the set.
    return { ok: false, reason: 'quota' };
  }
}

function emit() {
  const snap = list();
  for (const fn of listeners) { try { fn(snap); } catch { /* a listener must not break the list */ } }
}

export function onReferencesChange(fn) {
  listeners.add(fn);
  try { fn(list()); } catch { /* ignore */ }
  return () => listeners.delete(fn);
}

export function roleOf(id) {
  return ROLES.find((r) => r.id === id) || null;
}

export function list() {
  const { items } = load();
  return items.map((r, i) => ({
    id: r.id,
    name: r.name,
    role: r.role || null,
    roleLabel: r.role ? (roleOf(r.role) || {}).ar || r.role : null,
    order: i,
    bytes: r.src ? Math.round((r.src.length * 3) / 4) : 0,
    width: r.width || null,
    height: r.height || null
  }));
}

export function usedBytes() {
  return list().reduce((sum, r) => sum + r.bytes, 0);
}

export function budget() {
  return { used: usedBytes(), limit: BUDGET_BYTES, left: Math.max(0, BUDGET_BYTES - usedBytes()) };
}

// Add one picture with the role it plays. A role is required: an unlabelled reference is a picture the
// studio would have to guess about, and guessing is exactly what this tool must not do.
export function addReference({ src, name = '', role = null, width = null, height = null } = {}) {
  if (!src || typeof src !== 'string' || !src.startsWith('data:image/')) return { ok: false, reason: 'notImage' };
  if (!role || !roleOf(role)) return { ok: false, reason: 'needsRole' };
  const bytes = Math.round((src.length * 3) / 4);
  if (usedBytes() + bytes > BUDGET_BYTES) return { ok: false, reason: 'budget', need: bytes, ...budget() };
  const { items } = load();
  const item = { id: `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, src, name: String(name || '').slice(0, 80), role, width, height };
  items.push(item);
  const saved = persist();
  if (!saved.ok) { items.pop(); return saved; }
  emit();
  return { ok: true, id: item.id, role };
}

export function setRole(id, role) {
  if (!role || !roleOf(role)) return { ok: false, reason: 'needsRole' };
  const { items } = load();
  const item = items.find((r) => r.id === id);
  if (!item) return { ok: false, reason: 'notFound' };
  item.role = role;
  const saved = persist();
  if (saved.ok) emit();
  return saved.ok ? { ok: true } : saved;
}

export function removeReference(id) {
  const { items } = load();
  const at = items.findIndex((r) => r.id === id);
  if (at < 0) return { ok: false, reason: 'notFound' };
  const [gone] = items.splice(at, 1);
  const saved = persist();
  if (!saved.ok) { items.splice(at, 0, gone); return saved; }
  emit();
  return { ok: true };
}

// Order matters: the first reference of a role is the one the studio treats as primary.
export function moveReference(id, delta) {
  const { items } = load();
  const at = items.findIndex((r) => r.id === id);
  if (at < 0) return { ok: false, reason: 'notFound' };
  const to = Math.max(0, Math.min(items.length - 1, at + Number(delta || 0)));
  if (to === at) return { ok: false, reason: 'edge' };
  const [item] = items.splice(at, 1);
  items.splice(to, 0, item);
  const saved = persist();
  if (saved.ok) emit();
  return saved.ok ? { ok: true, at: to } : saved;
}

export function clearReferences() {
  load().items = [];
  const saved = persist();
  if (saved.ok) emit();
  return saved;
}

// What the next parts read: one entry per role, in order, and the roles nobody supplied — so a plan can
// say "the lighting is missing" instead of inventing it.
export function byRole() {
  const items = list();
  const out = {};
  for (const role of ROLES) out[role.id] = items.filter((r) => r.role === role.id);
  return out;
}

export function missingRoles() {
  const grouped = byRole();
  return ROLES.filter((r) => !grouped[r.id].length).map((r) => ({ id: r.id, ar: r.ar, en: r.en }));
}
