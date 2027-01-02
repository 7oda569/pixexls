// Knowledge versioning (req. 250): the design knowledge the project carries — design tokens, guides
// and the document's own numbers — kept as versions with a diff and a restore. The pixels have their
// own version history; this one is about the rules the design follows.
const KEY = 'px-knowledge-versions-v1';
const CAP = 30;

const SECTION = {
  colours: 'ألوان', type: 'مقاسات نص', spacing: 'مسافات', radius: 'حواف', base: 'الوحدة الأساسية'
};

export function capture(store) {
  const doc = store?.doc;
  if (!doc) return null;
  const t = doc.tokens || null;
  // No timestamp inside the compared payload: a snapshot that differs only by its clock would make
  // every press a "new version" and the list would be a record of button presses, not of changes.
  return {
    tokens: t ? JSON.parse(JSON.stringify(t)) : null,
    guides: (doc.guides || []).map((g) => ({ ...g })),
    meta: { name: doc.name || '', width: doc.width, height: doc.height, background: doc.background || '' }
  };
}

function readAll() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}
function writeAll(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-CAP))); return true; } catch { return false; }
}

export function list() {
  return readAll().map((v, i) => ({ ...v, at: v.at || v.data?.at || 0, index: i }));
}

// Records a version only when the knowledge actually differs from the last one, so the list is a
// record of changes rather than a record of button presses.
export function record(store, note = '') {
  const snap = capture(store);
  if (!snap) return { ok: false, reason: 'noDoc' };
  const all = readAll();
  const last = all[all.length - 1];
  if (last && JSON.stringify(last.data) === JSON.stringify(snap)) {
    return { ok: true, changed: false, id: last.id, count: all.length };
  }
  const entry = { id: `kv-${Date.now()}-${all.length}`, note: String(note || '').trim(), at: Date.now(), data: snap };
  all.push(entry);
  const ok = writeAll(all);
  return { ok, changed: true, id: entry.id, count: Math.min(all.length, CAP) };
}

const tokenLine = (t) => (t ? `${t.name}: ${t.value}` : '');

// Human diff between two captures: which sections changed and what changed inside them.
export function diff(a, b) {
  const out = [];
  if (!a || !b) return out;
  const ta = a.tokens || {};
  const tb = b.tokens || {};
  if (JSON.stringify(ta) === JSON.stringify(tb)) {
    // nothing
  } else if (!a.tokens || !b.tokens) {
    out.push({ section: 'tokens', label: 'توكنز التصميم', detail: a.tokens ? 'اتشالت' : 'اتضافت' });
  } else {
    for (const k of ['colours', 'type', 'spacing', 'radius']) {
      const A = ta[k] || [];
      const B = tb[k] || [];
      const added = B.filter((x) => !A.some((y) => y.name === x.name));
      const removed = A.filter((x) => !B.some((y) => y.name === x.name));
      const bits = [];
      // Same name in both: show the old value and the new one, so the row reads as a change and not
      // as two unrelated entries with plus and minus signs.
      for (const x of A) {
        const y = B.find((b2) => b2.name === x.name);
        if (y && y.value !== x.value) bits.push(`${x.name}: ${x.value} ← ${y.value}`);
      }
      for (const x of added) bits.push(`+ ${tokenLine(x)}`);
      for (const x of removed) bits.push(`− ${tokenLine(x)}`);
      if (bits.length) out.push({ section: k, label: SECTION[k] || k, detail: bits.join(' · ') });
    }
    if (ta.base !== tb.base || ta.baseSource !== tb.baseSource) {
      out.push({ section: 'base', label: SECTION.base, detail: `${ta.base ?? '—'} ← ${tb.base ?? '—'} (${ta.baseSource || '—'} ← ${tb.baseSource || '—'})` });
    }
  }
  const ga = JSON.stringify(a.guides || []);
  const gb = JSON.stringify(b.guides || []);
  if (ga !== gb) out.push({ section: 'guides', label: 'الأدلة', detail: `${(a.guides || []).length} ← ${(b.guides || []).length}` });
  const ma = JSON.stringify(a.meta || {});
  const mb = JSON.stringify(b.meta || {});
  if (ma !== mb) out.push({ section: 'meta', label: 'إعدادات المستند', detail: 'المقاس/الخلفية/الاسم اتغيّروا' });
  return out;
}

// Puts a version's knowledge back: tokens and guides, in one undo step.
export function restore(store, id) {
  const all = readAll();
  const v = all.find((x) => x.id === id);
  if (!v || !store?.doc) return { ok: false, reason: 'notFound' };
  const d = v.data;
  if (d.tokens) store.doc.tokens = JSON.parse(JSON.stringify(d.tokens));
  else delete store.doc.tokens;
  store.doc.guides = (d.guides || []).map((g) => ({ ...g }));
  // The snapshot carries the document's name and background, and those come back. The canvas size does
  // not: resizing a document from a knowledge version would recrop every layer for a button press the
  // person read as "put my tokens back". The panel says which half came back.
  const meta = d.meta || {};
  if (meta.name) store.doc.name = meta.name;
  if (meta.background) store.doc.background = meta.background;
  const sizeKept = !!meta.width && (meta.width !== store.doc.width || meta.height !== store.doc.height);
  store.commit('knowledge-restore', { coalesce: false });
  store.bus?.emit?.('doc:changed', store.doc);
  return { ok: true, tokens: !!d.tokens, guides: (d.guides || []).length, name: meta.name || '', sizeKept, size: sizeKept ? `${meta.width}×${meta.height}` : '' };
}

export function remove(id) {
  const all = readAll().filter((x) => x.id !== id);
  return writeAll(all);
}

export function toJson() {
  return JSON.stringify(readAll().map((v) => ({ id: v.id, note: v.note, at: new Date(v.at || v.data?.at || 0).toISOString(), data: v.data })), null, 2);
}
