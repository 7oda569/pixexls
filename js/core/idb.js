// Minimal IndexedDB wrapper (requirement 218/122: local persistence + crash recovery).
const DB_NAME = 'pixexls';
const DB_VERSION = 2;
const STORE = 'projects';
const VERSIONS = 'versions';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(VERSIONS)) {
        db.createObjectStore(VERSIONS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  return dbPromise;
}

async function tx(mode, fn, storeName = STORE) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeName, mode);
    const store = t.objectStore(storeName);
    let out;
    try { out = fn(store); } catch (err) { reject(err); return; }
    t.oncomplete = () => resolve(out?.result !== undefined ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('aborted'));
  });
}

export const idb = {
  async put(record) { return tx('readwrite', (s) => s.put(record)); },
  async get(id) { return tx('readonly', (s) => s.get(id)); },
  async all() { return tx('readonly', (s) => s.getAll()); },
  async remove(id) { return tx('readwrite', (s) => s.delete(id)); },
  available() { return typeof indexedDB !== 'undefined'; },
  versions: {
    async put(record) { return tx('readwrite', (s) => s.put(record), VERSIONS); },
    async get(id) { return tx('readonly', (s) => s.get(id), VERSIONS); },
    async all() { return tx('readonly', (s) => s.getAll(), VERSIONS); },
    async remove(id) { return tx('readwrite', (s) => s.delete(id), VERSIONS); }
  }
};
