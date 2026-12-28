// Minimal IndexedDB wrapper (requirement 218/122: local persistence + crash recovery).
const DB_NAME = 'pixexls';
const DB_VERSION = 3;
const STORE = 'projects';
const VERSIONS = 'versions';
// Video clips are far too big for the project JSON, so their bytes live here and the layer keeps
// only the asset id.
const ASSETS = 'videoAssets';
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
      if (!db.objectStoreNames.contains(ASSETS)) {
        db.createObjectStore(ASSETS, { keyPath: 'id' });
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
    // An IDBRequest must be read for its .result once the transaction is complete. The old
    // `out?.result !== undefined ? … : out` handed back the request object itself whenever the
    // result was undefined — so a get() for a missing key came back truthy.
    t.oncomplete = () => {
      if (out && typeof out === 'object' && 'result' in out) { resolve(out.result); return; }
      resolve(out);
    };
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
  video: {
    async put(record) { return tx('readwrite', (s) => s.put(record), ASSETS); },
    async get(id) { return tx('readonly', (s) => s.get(id), ASSETS); },
    async all() { return tx('readonly', (s) => s.getAll(), ASSETS); },
    async remove(id) { return tx('readwrite', (s) => s.delete(id), ASSETS); }
  },
  versions: {
    async put(record) { return tx('readwrite', (s) => s.put(record), VERSIONS); },
    async get(id) { return tx('readonly', (s) => s.get(id), VERSIONS); },
    async all() { return tx('readonly', (s) => s.getAll(), VERSIONS); },
    async remove(id) { return tx('readwrite', (s) => s.delete(id), VERSIONS); }
  }
};
