// Workspace profiles (req. 155): a named arrangement of the editor's own panels, so a designer can
// switch between "social post", "photo retouching" and "video" without rebuilding the workspace each
// time. A profile stores only what the app already remembers between reloads (which panel is docked
// where) — it does not touch the document.

const KEY = 'pixexls.workspaces.v1';
const ACTIVE_KEY = 'pixexls.workspace.active.v1';

export const SIDES = ['layers', 'channels', 'paths'];
export const BOTTOMS = ['properties', 'color', 'timeline'];

export const BUILTIN = [
  { id: 'builtin:social', name: { ar: 'سوشيال ميديا', en: 'Social media' }, layout: { side: 'layers', bottom: 'properties' }, builtin: true },
  { id: 'builtin:photo', name: { ar: 'تحرير صور', en: 'Photo editing' }, layout: { side: 'layers', bottom: 'color' }, builtin: true },
  { id: 'builtin:video', name: { ar: 'فيديو', en: 'Video' }, layout: { side: 'layers', bottom: 'timeline' }, builtin: true },
  { id: 'builtin:inspect', name: { ar: 'فحص الألوان', en: 'Colour inspect' }, layout: { side: 'channels', bottom: 'color' }, builtin: true }
];

const clean = (layout) => ({
  side: SIDES.includes(layout && layout.side) ? layout.side : 'layers',
  bottom: BOTTOMS.includes(layout && layout.bottom) ? layout.bottom : 'properties'
});

export function loadProfiles() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((p) => p && p.id && p.name && p.layout).map((p) => ({ ...p, layout: clean(p.layout) })) : [];
  } catch {
    return [];
  }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}

export function allProfiles() {
  return [...BUILTIN, ...loadProfiles()];
}

export function saveProfile(name, layout) {
  const title = String(name || '').trim();
  if (!title) return { ok: false, reason: 'noName' };
  const list = loadProfiles();
  if (list.some((p) => p.name === title)) return { ok: false, reason: 'duplicate' };
  const profile = { id: `user:${Date.now().toString(36)}`, name: title, layout: clean(layout) };
  list.push(profile);
  if (!write(list)) return { ok: false, reason: 'storage' };
  return { ok: true, profile };
}

// Overwriting keeps the same id, so "this is my profile" survives an update of its layout.
export function updateProfile(id, layout) {
  const list = loadProfiles();
  const row = list.find((p) => p.id === id);
  if (!row) return { ok: false, reason: 'notFound' };
  row.layout = clean(layout);
  if (!write(list)) return { ok: false, reason: 'storage' };
  return { ok: true, profile: row };
}

export function deleteProfile(id) {
  const list = loadProfiles();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return { ok: false, reason: 'notFound' };
  write(next);
  if (activeId() === id) setActive(null);
  return { ok: true };
}

export function activeId() {
  try { return localStorage.getItem(ACTIVE_KEY) || null; } catch { return null; }
}

export function setActive(id) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch { /* private mode */ }
}

export function profileById(id) {
  return allProfiles().find((p) => p.id === id) || null;
}

// What the profile matches right now — so the panel can say "you are here" instead of guessing.
export function matches(profile, layout) {
  if (!profile) return false;
  return profile.layout.side === layout.side && profile.layout.bottom === layout.bottom;
}

export function label(profile, ar = true) {
  if (!profile) return '';
  return typeof profile.name === 'string' ? profile.name : (ar ? profile.name.ar : profile.name.en);
}
