// Command history that travels — the palette's recents plus a file you can carry
// to another device. There is no account, so "syncing the command log" is a file.
export const LOG_VERSION = 1;
const KEY = 'pixexls.commandlog.v1';
const LEGACY_KEY = 'pixexls.recentCommands.v1';
const CAP = 60;

function safeGet(key) {
  try { return window.localStorage.getItem(key); } catch (err) { return null; }
}

function safeSet(key, value) {
  try { window.localStorage.setItem(key, value); return true; } catch (err) { return false; }
}

// Entries are { label, group, at } with `at` an ISO timestamp.
export function readLog() {
  let raw = null;
  try { raw = JSON.parse(safeGet(KEY) || '[]'); } catch (err) { raw = []; }
  const list = Array.isArray(raw) ? raw : [];
  const clean = list
    .filter((e) => e && typeof e.label === 'string' && e.label)
    .map((e) => ({
      label: e.label,
      group: typeof e.group === 'string' ? e.group : '',
      at: typeof e.at === 'string' && e.at ? e.at : new Date(0).toISOString()
    }));
  if (clean.length) return clean;
  // First run after an older build: keep the five labels it used to store.
  let legacy = [];
  try { legacy = JSON.parse(safeGet(LEGACY_KEY) || '[]'); } catch (err) { legacy = []; }
  if (!Array.isArray(legacy)) return [];
  return legacy
    .filter((x) => typeof x === 'string' && x)
    .map((label) => ({ label, group: '', at: new Date(0).toISOString() }));
}

function writeLog(entries) {
  const list = entries.slice(0, CAP);
  const ok = safeSet(KEY, JSON.stringify(list));
  // Keep the old key in step so anything still reading it sees the same order.
  safeSet(LEGACY_KEY, JSON.stringify(list.slice(0, 5).map((e) => e.label)));
  return ok;
}

export function recordCommand(label, group = '') {
  if (!label || typeof label !== 'string') return readLog();
  const entries = readLog().filter((e) => e.label !== label);
  entries.unshift({ label, group: typeof group === 'string' ? group : '', at: new Date().toISOString() });
  writeLog(entries);
  return entries;
}

export function recentLabels(limit = 5) {
  return readLog().slice(0, limit).map((e) => e.label);
}

export function clearLog() {
  writeLog([]);
  safeSet(KEY, '[]');
}

export function exportLog() {
  return {
    kind: 'pixexls-commandlog',
    version: LOG_VERSION,
    exportedAt: new Date().toISOString(),
    entries: readLog()
  };
}

export function logFileName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `pixexls-commandlog-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
}

// Merge instead of replace: the device you import on keeps its own history too.
// Same label twice counts once, at the newer timestamp.
export function importLog(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch (err) { return { ok: false, reason: 'notJson' }; }
  }
  if (!data || data.kind !== 'pixexls-commandlog' || !Array.isArray(data.entries)) {
    return { ok: false, reason: 'notLog' };
  }
  const byLabel = new Map();
  for (const e of readLog()) byLabel.set(e.label, e);
  const before = byLabel.size;
  for (const e of data.entries) {
    if (!e || typeof e.label !== 'string' || !e.label) continue;
    const at = typeof e.at === 'string' && e.at ? e.at : new Date(0).toISOString();
    const group = typeof e.group === 'string' ? e.group : '';
    const seen = byLabel.get(e.label);
    if (!seen || String(at) > String(seen.at)) byLabel.set(e.label, { label: e.label, group: group || seen.group, at });
  }
  const merged = [...byLabel.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  writeLog(merged);
  return { ok: true, added: merged.length - before, total: Math.min(merged.length, CAP) };
}
