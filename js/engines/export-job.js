// Export jobs that outlive the page.
// The MP4 exporter used to render every frame on the main thread and keep all of them in
// memory: a long export froze the tab, and leaving the page threw the work away. A job now
// owns its settings and its finished frames in IndexedDB, so coming back finds the export
// where it stopped instead of at zero.
//
// Every function here is safe to call when IndexedDB is missing (private mode): it resolves
// to null and the exporter just runs without checkpoints.

const DB_NAME = 'pixexls-export';
const DB_VER = 1;

// The last IndexedDB failure, so an export can say why its checkpoint did not land instead of
// quietly claiming one.
export let lastError = null;

function openDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VER); } catch { return resolve(null); }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('jobs')) db.createObjectStore('jobs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('frames')) db.createObjectStore('frames', { keyPath: ['jobId', 'index'] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { lastError = `open: ${req.error && req.error.message}`; resolve(null); };
    req.onblocked = () => { lastError = 'open: blocked'; resolve(null); };
  });
}

async function withStore(name, mode, run) {
  const db = await openDb();
  if (!db) return null;
  try {
    return await new Promise((resolve) => {
      let t;
      try { t = db.transaction(name, mode); } catch { return resolve(null); }
      let out = null;
      t.oncomplete = () => resolve(out);
      t.onerror = () => { lastError = `${name}: ${(t.error && t.error.message) || 'tx error'}`; resolve(null); };
      t.onabort = () => { lastError = `${name}: aborted`; resolve(null); };
      try { out = run(t.objectStore(name)); } catch (err) { lastError = `${name}: ${err && err.message}`; out = null; }
    });
  } finally {
    try { db.close(); } catch { /* ignore */ }
  }
}

function uid() {
  return `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// A new job: the settings it will run with, and the shape of the output it is aiming at.
export async function jobStart({ kind = 'mp4', params = {} } = {}) {
  const job = { id: uid(), kind, params, status: 'rendering', done: 0, total: Number(params.total) || 0, createdAt: Date.now(), updatedAt: Date.now() };
  await withStore('jobs', 'readwrite', (os) => os.put(job));
  return job;
}

export async function jobPatch(id, patch = {}) {
  if (!id) return null;
  return withStore('jobs', 'readwrite', (os) => {
    const req = os.get(id);
    req.onsuccess = () => {
      const job = req.result;
      if (!job) return;
      os.put({ ...job, ...patch, updatedAt: Date.now() });
    };
    return null;
  });
}

// The newest job that never finished. Only a job whose output shape still matches the
// current document is offered back: resuming a half-rendered video into a different canvas
// size would mix two different designs.
export async function jobLatest(match = {}) {
  const jobs = await withStore('jobs', 'readonly', (os) => {
    const out = { result: [] };
    const req = os.getAll();
    req.onsuccess = () => { out.result = req.result || []; };
    return out;
  });
  const list = Array.isArray(jobs) ? jobs : (jobs && jobs.result) || [];
  const open = list
    .filter((j) => j && j.status !== 'done' && j.status !== 'failed')
    .sort((a, b) => b.updatedAt - a.updatedAt);
  for (const j of open) {
    const p = j.params || {};
    if (match.width && Number(p.width) !== Number(match.width)) continue;
    if (match.height && Number(p.height) !== Number(match.height)) continue;
    if (match.total && Number(p.total) !== Number(match.total)) continue;
    if (match.timelineMs && Number(p.timelineMs) !== Number(match.timelineMs)) continue;
    return j;
  }
  return null;
}

export async function jobFrames(id) {
  if (!id) return [];
  const rows = await withStore('frames', 'readonly', (os) => {
    const out = { result: [] };
    const req = os.getAll();
    req.onsuccess = () => { out.result = req.result || []; };
    return out;
  });
  const list = Array.isArray(rows) ? rows : (rows && rows.result) || [];
  return list
    .filter((r) => r && r.jobId === id && r.bytes)
    .sort((a, b) => a.index - b.index);
}

export async function framePut(id, index, bytes) {
  if (!id) return;
  await withStore('frames', 'readwrite', (os) => os.put({ jobId: id, index, bytes }));
}

// Frames only: a fresh run clears what an older run left behind without deleting the job row
// it just created (that is the difference between this and jobClear).
export async function framesClear(id) {
  if (!id) return;
  await withStore('frames', 'readwrite', (os) => {
    const req = os.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      if (cur.value && cur.value.jobId === id) cur.delete();
      cur.continue();
    };
    return null;
  });
}

export async function jobClear(id) {
  if (!id) return;
  await withStore('frames', 'readwrite', (os) => {
    const req = os.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      if (cur.value && cur.value.jobId === id) cur.delete();
      cur.continue();
    };
    return null;
  });
  await withStore('jobs', 'readwrite', (os) => os.delete(id));
}

// Yielding to the page with a message task, not a timer: a hidden tab throttles timers to
// one a second but does not throttle message tasks, so the export keeps its speed while the
// tab is in the background and the UI stays clickable while it is visible.
let channel = null;
let waiters = [];
export function yieldToUi() {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') { setTimeout(resolve, 0); return; }
    if (!channel) {
      channel = new MessageChannel();
      channel.port1.onmessage = () => {
        const next = waiters.shift();
        if (next) next();
      };
      try { channel.port1.start?.(); } catch { /* ignore */ }
    }
    waiters.push(resolve);
    channel.port2.postMessage(0);
  });
}

// Keep the screen awake for the length of the export. On a phone the screen sleeping is what
// actually stops a long export, so this is the one API that prevents it instead of surviving it.
export async function keepAwake() {
  try {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return null;
    const lock = await navigator.wakeLock.request('screen');
    return lock;
  } catch { return null; }
}

export async function releaseAwake(lock) {
  try { await lock?.release?.(); } catch { /* ignore */ }
}
