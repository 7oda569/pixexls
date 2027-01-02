// Project knowledge index (req. 247): one place to search everything this project knows about itself —
// the edit history with its notes, the knowledge versions, the saved references, the architecture
// decisions and the saved prompt versions. Each item keeps a pointer back to the panel that owns it, so
// a search result is a way in, not a dead sentence.

import { buildLog, loadNotes } from './decision-log.js';
import { list as listKnowledge } from './knowledge-versions.js';
import { listVersions, listPrompts } from './prompt-history.js';
import { ADRS } from './adr.js';
import { listCollections } from './reference-collections.js';

export const KINDS = {
  decision: { ar: 'قرار تحرير', en: 'edit decision' },
  knowledge: { ar: 'نسخة معرفة', en: 'knowledge version' },
  reference: { ar: 'مرجع', en: 'reference' },
  adr: { ar: 'قرار هندسي', en: 'architecture decision' },
  prompt: { ar: 'نسخة برومبت', en: 'prompt version' }
};

// Where a hit lives, so the panel can offer the right button.
export const PANEL = {
  decision: 'decisions',
  knowledge: 'knowledge',
  reference: 'referenceSets',
  adr: 'adr',
  prompt: 'prompt'
};

const text = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

export function buildIndex(store, { limit = 400 } = {}) {
  const doc = store?.doc;
  const items = [];

  // Edit history with the user's own notes on a step.
  const notes = loadNotes();
  for (const row of buildLog(store).slice(-120)) {
    const note = notes[row.label] || '';
    const changed = row.changes ? [...(row.changes.added || []), ...(row.changes.changed || []), ...(row.changes.removed || [])].map(text).join(' · ') : '';
    items.push({
      id: `decision:${row.index}`,
      kind: 'decision',
      title: `${row.label}${note ? ` — ${note}` : ''}`,
      body: changed,
      at: row.time || 0,
      ref: row.index
    });
  }

  for (const v of listKnowledge()) {
    const snap = v.data || {};
    const parts = [
      snap.tokens ? Object.keys(snap.tokens).join(' ') : '',
      (snap.guides || []).length ? `${snap.guides.length} guides` : '',
      snap.meta ? `${snap.meta.name || ''} ${snap.meta.width || ''}×${snap.meta.height || ''}` : ''
    ].filter(Boolean);
    items.push({
      id: `knowledge:${v.id || v.index}`,
      kind: 'knowledge',
      title: v.note ? text(v.note) : `نسخة معرفة #${(v.index || 0) + 1}`,
      body: parts.join(' · '),
      at: v.at || 0,
      ref: v.id || v.index
    });
  }

  for (const c of listCollections(doc)) {
    for (const it of c.items || []) {
      const pal = it.analysis && it.analysis.palette ? it.analysis.palette.map((p) => p.hex).join(' ') : '';
      items.push({
        id: `reference:${c.id}:${it.id}`,
        kind: 'reference',
        title: `${it.name} — ${c.name}`,
        body: pal,
        at: it.addedAt || 0,
        ref: { collection: c.id, item: it.id }
      });
    }
  }

  for (const a of ADRS) {
    items.push({
      id: `adr:${a.id}`,
      kind: 'adr',
      title: `${a.id} — ${text(a.title)}`,
      body: text([a.context, a.decision, a.alternatives].filter(Boolean).join(' ')),
      at: 0,
      ref: a.id
    });
  }

  // The prompt panel writes every built prompt into its history, and the saved versions are a second,
  // smaller list. Indexing only the versions left «نسخة برومبت: ٠» after a person had built ten prompts
  // — measured on the published site, which is how this line got here.
  for (const h of listPrompts()) {
    items.push({
      id: `prompt:hist:${h.at}`,
      kind: 'prompt',
      title: text(h.idea) || 'برومبت من السجل',
      body: text(`${h.idea} ${h.prompt}`),
      at: h.at || 0,
      ref: h.at
    });
  }

  for (const v of listVersions()) {
    items.push({
      id: `prompt:${v.id}`,
      kind: 'prompt',
      title: v.name,
      body: text(`${v.idea} ${v.prompt}`),
      at: v.at || 0,
      ref: v.id
    });
  }

  return items.slice(0, limit);
}

export function counts(items) {
  const out = {};
  for (const it of items) out[it.kind] = (out[it.kind] || 0) + 1;
  return out;
}

export function search(items, query, { limit = 40 } = {}) {
  const q = text(query).toLowerCase();
  if (!q) return [];
  const terms = q.split(' ').filter(Boolean);
  const hits = [];
  for (const it of items) {
    const title = it.title.toLowerCase();
    const body = (it.body || '').toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (title.includes(t)) score += 3;
      else if (body.includes(t)) score += 1;
    }
    if (score > 0) hits.push({ ...it, score, snippet: snippet(it.body, terms) });
  }
  return hits.sort((a, b) => b.score - a.score || (b.at || 0) - (a.at || 0)).slice(0, limit);
}

function snippet(body, terms, size = 130) {
  const source = text(body);
  if (!source) return '';
  const lower = source.toLowerCase();
  let at = -1;
  for (const t of terms) { const i = lower.indexOf(t); if (i !== -1 && (at === -1 || i < at)) at = i; }
  if (at === -1) return source.slice(0, size);
  const from = Math.max(0, at - 40);
  return `${from > 0 ? '…' : ''}${source.slice(from, from + size)}${source.length > from + size ? '…' : ''}`;
}
