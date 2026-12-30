// Decision history (req. 249): what changed at each step, in plain words, with a place to write why
// and one press to bring a version back. All of it is read from the real undo stack, so a row can
// never describe an edit that did not happen.
const NOTE_KEY = 'px-decision-notes-v1';

export function summarize(before, after) {
  const b = new Map((before?.layers || []).map((l) => [l.id, l]));
  const a = new Map((after?.layers || []).map((l) => [l.id, l]));
  const added = [];
  const removed = [];
  const changed = [];
  for (const [id, l] of a) {
    const old = b.get(id);
    if (!old) added.push(l.name || l.type || 'طبقة');
    else if (JSON.stringify(old) !== JSON.stringify(l)) changed.push(l.name || l.type || 'طبقة');
  }
  for (const [id, l] of b) if (!a.has(id)) removed.push(l.name || l.type || 'طبقة');
  const docChanged = JSON.stringify({ ...before, layers: [] }) !== JSON.stringify({ ...after, layers: [] });
  return { added, removed, changed, docChanged, total: added.length + removed.length + changed.length };
}

// One entry per committed step, oldest first, each with its own change summary.
export function buildLog(store) {
  const h = store?.history;
  if (!h || !Array.isArray(h.stack)) return [];
  const out = [];
  for (let i = 0; i < h.stack.length; i += 1) {
    const before = i > 0 ? h.stack[i - 1] : null;
    const after = h.stack[i];
    out.push({
      index: i,
      label: h.labels[i] || 'edit',
      time: (h.times && h.times[i]) || 0,
      active: i === h.index,
      changes: before ? summarize(before, after) : { added: (after?.layers || []).map((l) => l.name || l.type), removed: [], changed: [], docChanged: true, total: (after?.layers || []).length }
    });
  }
  return out;
}

export function noteKey(entry) {
  return `${entry.time}-${entry.label}`;
}

export function loadNotes() {
  try { return JSON.parse(localStorage.getItem(NOTE_KEY) || '{}') || {}; } catch { return {}; }
}

export function setNote(key, text) {
  try {
    const all = loadNotes();
    const clean = String(text || '').trim();
    if (clean) all[key] = clean;
    else delete all[key];
    localStorage.setItem(NOTE_KEY, JSON.stringify(all));
    return true;
  } catch { return false; }
}

export function toMarkdown(entries, notes = {}, labels = {}) {
  const lines = ['# سجل القرارات', ''];
  for (const e of entries) {
    const when = e.time ? new Date(e.time).toLocaleString('ar-EG') : '—';
    const what = [];
    if (e.changes.added.length) what.push(`زود ${e.changes.added.length}: ${e.changes.added.join('، ')}`);
    if (e.changes.removed.length) what.push(`شال ${e.changes.removed.length}: ${e.changes.removed.join('، ')}`);
    if (e.changes.changed.length) what.push(`عدّل ${e.changes.changed.length}: ${e.changes.changed.join('، ')}`);
    if (!what.length) what.push('تغيير في المستند');
    lines.push(`## ${e.index + 1}. ${labels[e.label] || e.label} — ${when}`);
    lines.push(`- إيه اللي اتغير: ${what.join(' · ')}`);
    const note = notes[noteKey(e)];
    lines.push(`- ليه: ${note || '—'}`);
    lines.push('');
  }
  return lines.join('\n');
}
