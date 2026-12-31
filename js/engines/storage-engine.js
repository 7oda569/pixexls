// Storage Engine — projects in IndexedDB with autosave and crash recovery (req. 27/28/122/218).
import { idb } from '../core/idb.js';
import { modelDoc, validateDocument, DOC_VERSION } from './document-engine.js';
import { thumbnail } from './export-engine.js';

const LAST_KEY = 'pixexls:lastDocId';

export const storage = {
  available() { return idb.available(); },

  async save(doc, { withThumb = true } = {}) {
    if (!idb.available()) throw new Error('IndexedDB unavailable');
    let thumb = '';
    if (withThumb) {
      try { thumb = thumbnail(doc, 80); } catch { thumb = ''; }
    }
    const record = {
      id: doc.id,
      name: doc.name,
      width: doc.width,
      height: doc.height,
      updatedAt: new Date().toISOString(),
      thumb,
      data: modelDoc(doc)
    };
    await idb.put(record);
    try { localStorage.setItem(LAST_KEY, doc.id); } catch { /* private mode */ }
    return record;
  },

  async load(id) {
    const rec = await idb.get(id);
    if (!rec) return null;
    return validateDocument(rec.data);
  },

  async list() {
    if (!idb.available()) return [];
    const all = await idb.all();
    return all
      .map((r) => ({ id: r.id, name: r.name, width: r.width, height: r.height, updatedAt: r.updatedAt, thumb: r.thumb, version: Number(r.data && r.data.version) || 0 }))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  },

  async remove(id) { return idb.remove(id); },

  // Upgrade every stored project to the current document version (req. 142/271). Each project is loaded
  // through validateDocument (which runs the migrations) and written back, so the next open is already
  // current. Returns how many were old and how many were upgraded.
  async migrateAll() {
    if (!idb.available()) return { checked: 0, migrated: 0, failed: 0, current: DOC_VERSION };
    const all = await idb.all();
    let migrated = 0;
    let failed = 0;
    for (const rec of all) {
      const version = Number(rec.data && rec.data.version) || 0;
      if (version >= DOC_VERSION) continue;
      try {
        const doc = validateDocument(rec.data);
        await this.save(doc, { withThumb: false });
        migrated += 1;
      } catch { failed += 1; }
    }
    return { checked: all.length, migrated, failed, current: DOC_VERSION };
  },

  lastId() {
    try { return localStorage.getItem(LAST_KEY); } catch { return null; }
  },

  clearLast() {
    try { localStorage.removeItem(LAST_KEY); } catch { /* ignore */ }
  }
};

// ---------- version history ----------
export const versions = {
  async save(doc, label = '') {
    const record = {
      id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      docId: doc.id,
      label: String(label || '').slice(0, 60),
      createdAt: new Date().toISOString(),
      width: doc.width,
      height: doc.height,
      layers: doc.layers.length,
      data: modelDoc(doc)
    };
    await idb.versions.put(record);
    return record;
  },
  async list(docId = null) {
    const all = await idb.versions.all();
    return all
      .filter((v) => !docId || v.docId === docId)
      .map(({ data, ...meta }) => meta)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  },
  async load(id) {
    const rec = await idb.versions.get(id);
    if (!rec) return null;
    return validateDocument(rec.data);
  },
  async remove(id) { return idb.versions.remove(id); }
};

// Debounced autosave with a status callback so the UI can show "saving/saved".
export function createAutosave(onStatus, delay = 900) {
  let timer = null;
  let pendingDoc = null;
  const api = {
    schedule(doc) {
      pendingDoc = doc;
      onStatus?.('saving');
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        timer = null;
        const target = pendingDoc;
        pendingDoc = null;
        if (!target) return;
        try {
          await storage.save(target);
          onStatus?.('saved');
        } catch (err) {
          console.error('[autosave]', err);
          // The reason travels with the status: "not saved" alone does not tell the person whether to
          // free space or export a backup before closing the tab.
          api.lastError = err;
          onStatus?.('error', err);
        }
      }, delay);
    },
    flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (pendingDoc) {
        const target = pendingDoc;
        pendingDoc = null;
        return storage.save(target).catch(() => {});
      }
      return Promise.resolve();
    },
    cancel() {
      if (timer) { clearTimeout(timer); timer = null; }
      pendingDoc = null;
    },
    lastError: null
  };
  return api;
}

// The sentence the person reads when a save fails, chosen by the reason. Exported so the wording is
// tested instead of assumed.
export function saveFailureMessage(err, ar = true) {
  const name = String(err && err.name || '');
  const msg = String(err && err.message || err || '');
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return ar
      ? 'مساحة التخزين اتملّت — شغلك لسه على الشاشة بس مش محفوظ. افتح «المشاريع» وامسح مشروع قديم، أو صدّر نسخة من شغلك.'
      : 'Storage is full — your work is still on screen but not saved. Open Projects and delete an old one, or export a copy.';
  }
  if (/IndexedDB unavailable|unavailable/i.test(msg)) {
    return ar
      ? 'المتصفح مش بيسمح بالحفظ هنا (وضع خاص؟) — صدّر شغلك كملف قبل ما تقفل الصفحة.'
      : 'This browser is not allowing saves here (private mode?) — export your work as a file before closing the page.';
  }
  return ar
    ? 'الحفظ فشل — صدّر نسخة من شغلك قبل ما تقفل الصفحة، وجرّب تاني.'
    : 'Saving failed — export a copy of your work before closing the page, then try again.';
}
