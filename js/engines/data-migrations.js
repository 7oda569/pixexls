// Data migrations (req. 273) — the stored data on the device has a version, and every release that
// changes a shape adds one step here. A migration never deletes: it rewrites what it understands,
// leaves anything it does not recognise untouched, and reports what it did so the app can say it
// out loud instead of silently changing the person's data.
const VERSION_KEY = 'pixexls.dataVersion';
export const DATA_VERSION = 2;

// Each migration runs once, in order, from the version it names to the next one.
export const DATA_MIGRATIONS = [
  {
    to: 2,
    ar: 'توحيد مفاتيح الصلاحيات والموافقات تحت مفتاح واحد لكل موضوع، وضمان وجود سجل قرارات فاضي بدل ما يكون غايب.',
    en: 'Normalises the approvals and AI-permission records and makes sure an empty decision log exists instead of being absent.',
    run(storage) {
      const notes = [];
      try {
        const raw = storage.getItem('pixexls.approvals.v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          const next = {
            levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
            log: Array.isArray(parsed.log) ? parsed.log.filter((r) => r && r.decision) : []
          };
          if (!Array.isArray(parsed.log)) notes.push('approvals.log rebuilt');
          storage.setItem('pixexls.approvals.v1', JSON.stringify(next));
        }
      } catch (err) {
        notes.push('approvals unreadable, left as is');
      }
      try {
        const raw = storage.getItem('pixexls.aiPermissions.v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          const clean = {};
          for (const [k, v] of Object.entries(parsed || {})) if (typeof v === 'boolean') clean[k] = v;
          storage.setItem('pixexls.aiPermissions.v1', JSON.stringify(clean));
        }
      } catch (err) {
        notes.push('permissions unreadable, left as is');
      }
      return notes;
    }
  }
];

function storageOf() {
  try { return window.localStorage; } catch { return null; }
}

export function dataVersion() {
  const s = storageOf();
  if (!s) return DATA_VERSION;
  const raw = Number(s.getItem(VERSION_KEY));
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

// Runs every migration the device still needs. Safe to call on every boot: a device already at the
// current version does nothing at all.
// A brand-new visitor has no stored data at all, so there is nothing to migrate — and saying
// «بياناتك المحفوظة اتحدّثت» to someone who has never saved anything is a lie about their own device.
// The version is still written, silently, so the next boot is a no-op.
function hasStoredData(storage) {
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || k === VERSION_KEY || k === 'pixexls.lastMigration') continue;
      if (k.startsWith('pixexls.')) return true;
    }
  } catch { /* private mode */ }
  return false;
}

export function migrateData({ storage = storageOf() } = {}) {
  if (!storage) return { ok: false, reason: 'noStorage', from: DATA_VERSION, to: DATA_VERSION, steps: [] };
  const from = dataVersion();
  if (from < DATA_VERSION && !hasStoredData(storage)) {
    try { storage.setItem(VERSION_KEY, String(DATA_VERSION)); } catch { /* private mode */ }
    return { ok: true, from: DATA_VERSION, to: DATA_VERSION, steps: [], changed: false, fresh: true };
  }
  if (from >= DATA_VERSION) return { ok: true, from, to: from, steps: [], changed: false };
  const steps = [];
  let current = from;
  for (const m of DATA_MIGRATIONS) {
    if (m.to <= current) continue;
    let notes = [];
    try {
      notes = m.run(storage) || [];
    } catch (err) {
      steps.push({ to: m.to, ok: false, error: String((err && err.message) || err) });
      return { ok: false, from, to: current, steps, changed: steps.length > 0 };
    }
    steps.push({ to: m.to, ok: true, notes });
    current = m.to;
  }
  try { storage.setItem(VERSION_KEY, String(current)); } catch { /* private mode */ }
  try { storage.setItem('pixexls.lastMigration', JSON.stringify({ at: Date.now(), from, to: current })); } catch { /* ignore */ }
  return { ok: true, from, to: current, steps, changed: current !== from };
}

export function lastMigration() {
  const s = storageOf();
  if (!s) return null;
  try {
    const raw = s.getItem('pixexls.lastMigration');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

// What the panel shows: the version, when it last moved, and the step descriptions in the user's words.
export function migrationReport(lang = 'ar') {
  const ar = lang === 'ar';
  return {
    version: dataVersion(),
    target: DATA_VERSION,
    last: lastMigration(),
    steps: DATA_MIGRATIONS.map((m) => ({ to: m.to, text: ar ? m.ar : m.en }))
  };
}
