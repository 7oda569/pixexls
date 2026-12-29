// Edit engine — one place where a proposed change waits for approval.
// Nothing here touches the document: staging only records what a change would do, so the same
// suggestion can be previewed, argued with, cancelled, and applied as exactly one history step.

export function makeEditSession() {
  return { staged: null, entries: [], rev: 0 };
}

// A staged change carries the suggestion it came from, so the UI can name it and the user can
// refuse it without any of it having happened.
export function stageSuggestion(session, suggestion) {
  if (!session || !suggestion || !Array.isArray(suggestion.changes) || !suggestion.changes.length) {
    return { ok: false, reason: 'nothing', session };
  }
  session.staged = {
    id: suggestion.id,
    title: suggestion.title || suggestion.id,
    why: suggestion.why || '',
    confidence: suggestion.confidence ?? null,
    kind: suggestion.kind || 'edit'
  };
  session.entries = suggestion.changes.map((ch) => ({
    layerId: ch.layerId,
    before: { ...ch.before },
    after: { ...ch.after },
    // Every row starts included; the review panel lets one row be left out, so a proposal is
    // edited by the person who owns the design instead of being taken or left whole.
    include: true
  }));
  session.rev += 1;
  return { ok: true, count: session.entries.length, session };
}

export function clearSession(session) {
  if (!session) return session;
  session.staged = null;
  session.entries = [];
  session.rev += 1;
  return session;
}

export function isStaged(session) {
  return !!(session && session.staged && session.entries.length);
}

// What the user is about to approve, with the layer names and the exact numbers.
export function stagedRows(doc, session) {
  if (!isStaged(session)) return [];
  const byId = new Map(((doc && doc.layers) || []).map((l) => [l.id, l]));
  return session.entries.map((e) => {
    const layer = byId.get(e.layerId);
    return {
      layerId: e.layerId,
      name: layer ? layer.name : e.layerId,
      before: e.before,
      after: e.after,
      include: e.include !== false,
      fields: Object.keys(e.after)
    };
  });
}

const fmt = (v) => (typeof v === 'number' ? String(Math.round(v)) : String(v));

// A one-line "before → after" per changed field, so approval is informed rather than hopeful.
export function describeRow(row) {
  return row.fields.map((f) => `${f}: ${fmt(row.before[f])} → ${fmt(row.after[f])}`).join(' · ');
}

// Leave one row out of the proposal (or put it back) without staging a different proposal.
export function setEntryIncluded(session, index, include) {
  if (!isStaged(session)) return { ok: false, reason: 'nothingStaged' };
  const entry = session.entries[index];
  if (!entry) return { ok: false, reason: 'noRow' };
  entry.include = !!include;
  session.rev += 1;
  return { ok: true, included: session.entries.filter((e) => e.include !== false).length };
}

export function includedCount(session) {
  if (!isStaged(session)) return 0;
  return session.entries.filter((e) => e.include !== false).length;
}

// Apply everything as one history step. Returns what happened, or why nothing did.
export function applySession(store, session) {
  if (!store || !isStaged(session)) return { ok: false, reason: 'nothingStaged' };
  const byId = new Map(((store.doc && store.doc.layers) || []).map((l) => [l.id, l]));
  let applied = 0;
  const missing = [];
  for (const e of session.entries) {
    if (e.include === false) continue; // the person reviewing left this row out
    if (!byId.has(e.layerId)) { missing.push(e.layerId); continue; }
    store.updateLayer(e.layerId, { ...e.after }, { commit: false });
    applied += 1;
  }
  if (!applied) return { ok: false, reason: missing.length ? 'noLayers' : 'nothingIncluded', missing };
  store.commit(`edit:${session.staged.id}`);
  const label = session.staged.title;
  clearSession(session);
  return { ok: true, applied, missing, label };
}
