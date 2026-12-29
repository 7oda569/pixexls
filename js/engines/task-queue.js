// One queue for the long jobs (req. 116).
// Until now every long operation ran wherever it was started: two exports could fight for the
// same engine, a job that threw left no trace, and closing the page lost the fact that anything
// was running. The queue runs one job at a time, reports progress to one place, keeps a record in
// IndexedDB, and marks a job that was cut off as interrupted instead of pretending it finished.
import { jobStart, jobPatch, jobClear, jobLatest } from './export-job.js';

let seq = 0;
const pending = [];
let running = null;
const listeners = new Set();

function emit() {
  const state = snapshot();
  for (const fn of listeners) {
    try { fn(state); } catch { /* a listener must not break the queue */ }
  }
}

export function onTaskChange(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

export function snapshot() {
  return {
    running: running ? { id: running.id, kind: running.kind, label: running.label, done: running.done, total: running.total } : null,
    queued: pending.map((j) => ({ id: j.id, kind: j.kind, label: j.label }))
  };
}

// run(signal, progress) — progress(done, total) is how a job reports itself.
export function enqueue({ kind = 'task', label = '', run, total = 0 } = {}) {
  const job = { id: `q-${Date.now().toString(36)}-${(seq += 1)}`, kind, label, run, done: 0, total, status: 'queued' };
  pending.push(job);
  emit();
  drain();
  return job.id;
}

async function drain() {
  if (running || !pending.length) return;
  running = pending.shift();
  running.status = 'running';
  let record = null;
  try {
    record = await jobStart({ kind: `queue:${running.kind}`, params: { label: running.label, total: running.total } });
  } catch { record = null; }
  emit();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const progress = (done, total) => {
    running.done = Number(done) || 0;
    if (total) running.total = Number(total) || 0;
    if (record) jobPatch(record.id, { done: running.done, total: running.total }).catch(() => {});
    emit();
  };
  try {
    const result = await running.run(controller ? controller.signal : null, progress);
    running.status = 'done';
    if (record) await jobClear(record.id);
    running = null;
    emit();
    drain();
    return result;
  } catch (err) {
    running.status = 'failed';
    if (record) await jobPatch(record.id, { status: 'failed', error: String((err && err.message) || err).slice(0, 200) });
    const failed = running;
    running = null;
    emit();
    drain();
    return { ok: false, reason: 'taskFailed', kind: failed.kind, message: String((err && err.message) || err) };
  }
}

// After a reload: a queue job that never finished is reported as interrupted, never as done.
export async function interruptedJobs() {
  const out = [];
  const job = await jobLatest({}).catch(() => null);
  if (job && String(job.kind || '').startsWith('queue:')) {
    // It never got to finish, so say that in the record instead of leaving it looking active.
    if (job.status !== 'interrupted') await jobPatch(job.id, { status: 'interrupted' }).catch(() => {});
    out.push({ ...job, status: 'interrupted' });
  }
  return out;
}

// A promise for a job, for callers that want to await their own work.
export function runQueued(opts) {
  return new Promise((resolve) => {
    const wrapped = {
      ...opts,
      run: async (signal, progress) => {
        try {
          const result = await opts.run(signal, progress);
          resolve(result);
          return result;
        } catch (err) {
          // The caller still gets an answer, and the queue still records the failure.
          resolve({ ok: false, reason: 'taskFailed', message: String((err && err.message) || err) });
          throw err;
        }
      }
    };
    enqueue(wrapped);
  });
}

// The one place the user sees the queue: a small pill that only exists while something runs.
export function mountTaskPill() {
  if (typeof document === 'undefined' || document.getElementById('task-pill')) return null;
  const el = document.createElement('div');
  el.id = 'task-pill';
  el.hidden = true;
  document.body.appendChild(el);
  onTaskChange((state) => {
    const r = state.running;
    if (!r) { el.hidden = true; return; }
    el.hidden = false;
    const pct = r.total ? ` · ${Math.min(100, Math.round((r.done / r.total) * 100))}%` : '';
    el.textContent = `${r.label || r.kind}${pct}`;
  });
  return el;
}
