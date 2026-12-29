// Approvals — the policy and the record behind human-in-the-loop (req. 100).
// Two things live here: how much review the person wants per category, and a log of every
// decision that was taken (applied / declined, how many rows, when). Nothing is applied by
// reading this file; it only answers "does this need a review?" and remembers what happened.
const KEY = 'pixexls.approvals.v1';

export const CATEGORIES = [
  { id: 'geometry', ar: 'تحريك ومحاذاة', en: 'Move and align' },
  { id: 'text', ar: 'نصوص', en: 'Text' },
  { id: 'image', ar: 'صور', en: 'Images' },
  { id: 'destructive', ar: 'حذف أو إخفاء طبقات', en: 'Deleting or hiding layers' }
];

export const LEVELS = [
  { id: 'always', ar: 'راجعني دايمًا', en: 'Always review' },
  { id: 'risky', ar: 'راجع الخطير بس', en: 'Review risky ones only' }
];

const DEFAULTS = { levels: { geometry: 'always', text: 'always', image: 'always', destructive: 'always' }, log: [] };

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS, levels: { ...DEFAULTS.levels }, log: [] };
    const parsed = JSON.parse(raw);
    return {
      levels: { ...DEFAULTS.levels, ...(parsed.levels || {}) },
      log: Array.isArray(parsed.log) ? parsed.log.slice(0, 60) : []
    };
  } catch {
    return { ...DEFAULTS, levels: { ...DEFAULTS.levels }, log: [] };
  }
}

function write(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: keep in memory */ }
  return state;
}

export function getPolicy() {
  return read();
}

export function setLevel(category, level) {
  const state = read();
  if (!CATEGORIES.some((c) => c.id === category)) return { ok: false, reason: 'unknownCategory' };
  if (!LEVELS.some((l) => l.id === level)) return { ok: false, reason: 'unknownLevel' };
  state.levels[category] = level;
  write(state);
  return { ok: true, levels: state.levels };
}

// A proposal is risky when it touches an image bitmap or asks to hide/remove anything: those are
// the changes a person cannot spot at a glance in the panel.
export function proposalRisk(proposal) {
  if (!proposal) return 'geometry';
  if (proposal.kind === 'image') return 'destructive';
  const fields = new Set();
  for (const ch of proposal.changes || []) for (const f of Object.keys(ch.after || {})) fields.add(f);
  if (fields.has('hidden') || fields.has('ops') || fields.has('deleted')) return 'destructive';
  if (fields.has('text')) return 'text';
  return 'geometry';
}

export function needsReview(proposal) {
  const policy = read();
  const risk = proposalRisk(proposal);
  const level = policy.levels[risk] || policy.levels[risk === 'destructive' ? 'destructive' : 'geometry'] || 'always';
  return { review: level === 'always' || risk === 'destructive', risk, level };
}

// Every decision is written down with what it was about, so "what did the assistant change?"
// has an answer later without digging through undo history.
export function logDecision({ title, risk, rows, decision, note = '' }) {
  const state = read();
  state.log.unshift({
    at: Date.now(),
    title: String(title || ''),
    risk: String(risk || ''),
    rows: Number(rows) || 0,
    decision: decision === 'applied' ? 'applied' : 'declined',
    note: String(note || '').slice(0, 160)
  });
  state.log = state.log.slice(0, 60);
  write(state);
  return state.log;
}

export function clearLog() {
  const state = read();
  state.log = [];
  return write(state);
}

export function summary() {
  const { log } = read();
  const applied = log.filter((r) => r.decision === 'applied').length;
  return { total: log.length, applied, declined: log.length - applied };
}
