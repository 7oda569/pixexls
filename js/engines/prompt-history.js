// Prompt history — the last prompts you built, on this device only. A designer iterates:
// losing the prompt that worked is worse than losing the picture it made.
const KEY = 'pixexls.prompts.v1';
const MAX = 20;

const read = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.prompt === 'string') : [];
  } catch (err) { return []; }
};

const write = (list) => {
  try { window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch (err) { return false; }
};

export function addPrompt(entry = {}) {
  const prompt = String(entry.prompt || '').trim();
  if (!prompt) return { ok: false, reason: 'empty' };
  const item = {
    prompt,
    negative: String(entry.negative || ''),
    idea: String(entry.idea || '').slice(0, 200),
    design: String(entry.design || ''),
    style: String(entry.style || ''),
    ratio: String(entry.ratio || ''),
    seed: Number(entry.seed || 0),
    at: Date.now()
  };
  const list = read().filter((e) => e.prompt !== prompt);
  list.unshift(item);
  write(list);
  return { ok: true, count: Math.min(list.length, MAX) };
}

export function listPrompts() {
  return read();
}

export function clearPrompts() {
  write([]);
  return { ok: true };
}

export function promptFileName(item) {
  const d = new Date(item && item.at ? item.at : Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `pixexls-prompt-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
}

// ---------- named versions (req. 296) ----------
// The rolling list above keeps the last 20 prompts; a version is a prompt the user decided to keep,
// with a name, so it can be restored and compared later. Two stores on purpose: pruning the rolling
// list must never delete a version someone named.
const VKEY = 'pixexls.prompt.versions.v1';
const VMAX = 50;

const readV = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(VKEY) || '[]');
    return Array.isArray(raw) ? raw.filter((v) => v && v.id && typeof v.prompt === 'string') : [];
  } catch { return []; }
};
const writeV = (list) => {
  try { window.localStorage.setItem(VKEY, JSON.stringify(list.slice(0, VMAX))); return true; } catch { return false; }
};

export function listVersions() {
  return readV().slice().sort((a, b) => (b.at || 0) - (a.at || 0));
}

export function saveVersion(name, entry = {}) {
  const prompt = String(entry.prompt || '').trim();
  const title = String(name || '').trim();
  if (!prompt) return { ok: false, reason: 'empty' };
  if (!title) return { ok: false, reason: 'noName' };
  const list = readV();
  if (list.length >= VMAX) return { ok: false, reason: 'full', limit: VMAX };
  const version = {
    id: `pv-${Date.now().toString(36)}`,
    name: title.slice(0, 60),
    prompt,
    negative: String(entry.negative || ''),
    idea: String(entry.idea || '').slice(0, 200),
    design: String(entry.design || ''),
    style: String(entry.style || ''),
    ratio: String(entry.ratio || ''),
    seed: Number(entry.seed || 0),
    at: Date.now()
  };
  list.push(version);
  if (!writeV(list)) return { ok: false, reason: 'storage' };
  return { ok: true, version };
}

export function deleteVersion(id) {
  const list = readV();
  const next = list.filter((v) => v.id !== id);
  if (next.length === list.length) return { ok: false, reason: 'notFound' };
  writeV(next);
  return { ok: true };
}

export function renameVersion(id, name) {
  const list = readV();
  const row = list.find((v) => v.id === id);
  if (!row) return { ok: false, reason: 'notFound' };
  const title = String(name || '').trim();
  if (!title) return { ok: false, reason: 'noName' };
  row.name = title.slice(0, 60);
  writeV(list);
  return { ok: true, version: row };
}

// What changed between two versions: the settings that differ, and which words were added or removed
// from the prompt text. Word level, so "golden light" → "warm light" reads as two changes, not a
// whole new paragraph.
const words = (text) => String(text || '').toLowerCase().split(/[\s,]+/).filter(Boolean);

export function diffVersions(a, b) {
  if (!a || !b) return { ok: false, reason: 'missing' };
  const fields = ['design', 'style', 'ratio', 'seed', 'negative'];
  const changed = fields.filter((f) => String(a[f] || '') !== String(b[f] || ''))
    .map((f) => ({ field: f, from: a[f] ?? '', to: b[f] ?? '' }));
  const before = words(a.prompt);
  const after = words(b.prompt);
  // Words that only moved because a setting changed (a ratio written into the text) are not prompt
  // edits: they are reported once, as the setting that changed.
  const fromSettings = new Set(changed.flatMap((c) => [...words(c.from), ...words(c.to)]));
  const added = after.filter((w) => !before.includes(w) && !fromSettings.has(w));
  const removed = before.filter((w) => !after.includes(w) && !fromSettings.has(w));
  return { ok: true, changed, added: [...new Set(added)], removed: [...new Set(removed)], same: !changed.length && !added.length && !removed.length };
}
