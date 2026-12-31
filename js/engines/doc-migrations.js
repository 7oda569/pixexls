// Document migrations (req. 142) and the backward-compatibility promise (req. 271): a project saved by
// an older build must still open, and it must open the same — not "mostly".
//
// Every migration is a pure function over a raw document object, applied in order until the document
// reaches CURRENT. Nothing here throws on a missing field: an old file is expected to be missing things.
// The steps are recorded so the app can tell the user what happened to their file.

export const CURRENT = 2;

export const MIGRATIONS = [
  {
    from: 0,
    to: 1,
    name: 'legacy-document',
    note: 'ملف من نسخة قديمة: طبقات بدون سجل رسم، ونص بلون/حجم بالأسماء القديمة',
    run(doc) {
      const layers = Array.isArray(doc.layers) ? doc.layers : [];
      for (const l of layers) {
        if (!l || typeof l !== 'object') continue;
        if (l.type === 'raster' && !Array.isArray(l.ops)) l.ops = [];
        // Text used to store `fill` and `fontSize`; the current model reads `color` and `size`.
        if (l.type === 'text') {
          if (l.color == null && l.fill != null) l.color = l.fill;
          if (l.size == null && l.fontSize != null) l.size = l.fontSize;
        }
        if (l.rotation == null) l.rotation = 0;
      }
      if (!Array.isArray(doc.layers)) doc.layers = layers;
      return doc;
    }
  },
  {
    from: 1,
    to: 2,
    name: 'layout-and-frames',
    note: 'تخطيط ذكي وحركات: حقول اختيارية بقت مضمونة الشكل',
    run(doc) {
      // smartLayout is optional, but when present it must be the current shape (or dropped).
      if (doc.smartLayout && (!Array.isArray(doc.smartLayout.sizes) || !doc.smartLayout.sizes.length)) doc.smartLayout = null;
      if (!Array.isArray(doc.frames)) doc.frames = [];
      if (!Array.isArray(doc.audioTracks)) doc.audioTracks = doc.audio && doc.audio.src ? [doc.audio] : [];
      if (!doc.bleed || typeof doc.bleed !== 'object') doc.bleed = { top: 0, right: 0, bottom: 0, left: 0 };
      if (!Array.isArray(doc.guides)) doc.guides = [];
      return doc;
    }
  }
];

const versionOf = (raw) => {
  const v = Number(raw && raw.version);
  return Number.isFinite(v) ? v : 0;
};

// Migrate in place and report what was applied. A file already at CURRENT comes back untouched.
// A file from a NEWER build (version > CURRENT) is a different case: it is not upgraded and it is not
// pretending to be current. It comes back with `tooNew: true` so the app can say so instead of silently
// opening a file that may have fields this build has never heard of.
export function migrateDocument(raw) {
  if (!raw || typeof raw !== 'object') return { doc: raw, from: 0, to: 0, applied: [], tooNew: false };
  const from = versionOf(raw);
  const tooNew = from > CURRENT;
  let doc = raw;
  const applied = [];
  let v = from;
  while (v < CURRENT) {
    const step = MIGRATIONS.find((m) => m.from === v);
    if (!step) break;
    doc = step.run(doc) || doc;
    applied.push({ name: step.name, note: step.note, to: step.to });
    v = step.to;
  }
  doc.version = Math.max(v, CURRENT);
  return { doc, from, to: doc.version, applied, tooNew };
}
