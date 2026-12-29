// Project safety (reqs 276, 281, 284, 285): a written project-file spec with a validator, an
// integrity check that actually hashes the payload, format detection from the bytes themselves, and a
// single-tab lock so two tabs cannot write the same local project at once.
import { modelDoc } from './document-engine.js';

export const SPEC = {
  version: 1,
  app: 'pixexls',
  kind: 'project',
  fields: [
    ['app', 'string', 'ثابت "pixexls" — بيميّز الملف من أي JSON تاني.'],
    ['kind', 'string', 'ثابت "project".'],
    ['formatVersion', 'number', 'نسخة الصيغة؛ الترقية بتحصل عند الفتح.'],
    ['exportedAt', 'string', 'وقت التصدير ISO.'],
    ['integrity', 'object', 'اختياري: { algo, checksum, assets } — بيتحقق منه لو موجود.'],
    ['document', 'object', 'المستند نفسه (modelDoc): المقاس والطبقات والأصول.']
  ]
};

// FNV-1a 32-bit over the UTF-8 bytes — small, deterministic, and enough to catch a truncated or
// hand-edited file. It is an integrity check, not a signature.
export function checksum(text) {
  let h = 0x811c9dc5;
  const bytes = new TextEncoder().encode(String(text));
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function buildProject(doc) {
  const document = modelDoc(doc);
  const body = JSON.stringify(document);
  const assets = [];
  for (const l of doc?.layers || []) {
    if (l.assetId) assets.push({ id: l.assetId, layer: l.name, kind: l.type });
    if (l.type === 'image' && l.ops) for (const op of l.ops) if (op.type === 'image' && op.src) assets.push({ id: `inline-${l.id}`, layer: l.name, kind: 'embedded-image', bytes: op.src.length });
  }
  return {
    app: SPEC.app,
    kind: SPEC.kind,
    formatVersion: SPEC.version,
    exportedAt: new Date().toISOString(),
    integrity: { algo: 'fnv1a32', checksum: checksum(body), assets },
    document
  };
}

// The validator: structure first, then the checksum, then the assets the document says it needs.
export function validateProject(raw) {
  const errors = [];
  const warnings = [];
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return { ok: false, errors: ['الملف مش JSON صالح.'], warnings: [], checksum: null }; }
  }
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['مفيش كائن في الملف.'], warnings: [], checksum: null };
  if (obj.app !== SPEC.app) errors.push('app مش "pixexls".');
  if (obj.kind !== SPEC.kind) errors.push('kind مش "project".');
  if (!Number.isFinite(Number(obj.formatVersion))) errors.push('formatVersion مش رقم.');
  else if (Number(obj.formatVersion) > SPEC.version) warnings.push(`الملف بنسخة أحدث (${obj.formatVersion}) من اللي البرنامج يعرفها (${SPEC.version}).`);
  const doc = obj.document;
  if (!doc || typeof doc !== 'object') errors.push('مفيش document.');
  else {
    if (!Number.isFinite(Number(doc.width)) || Number(doc.width) <= 0) errors.push('عرض المستند غير صالح.');
    if (!Number.isFinite(Number(doc.height)) || Number(doc.height) <= 0) errors.push('ارتفاع المستند غير صالح.');
    if (!Array.isArray(doc.layers)) errors.push('الطبقات مش مصفوفة.');
  }
  let checksumState = 'absent';
  if (obj.integrity && obj.integrity.checksum) {
    const actual = checksum(JSON.stringify(doc));
    checksumState = actual === obj.integrity.checksum ? 'match' : 'mismatch';
    if (checksumState === 'mismatch') errors.push(`البصمة مش مطابقة (متوقع ${obj.integrity.checksum}، المحسوب ${actual}) — الملف اتعدّل أو اتقطع.`);
  } else {
    warnings.push('مفيش بصمة في الملف — مينفعش نتأكد إنه ما اتغيّرش.');
  }
  const listed = new Set((obj.integrity?.assets || []).map((a) => a.id));
  const needed = [];
  for (const l of doc?.layers || []) {
    if (l.assetId && !listed.has(l.assetId)) needed.push({ id: l.assetId, layer: l.name });
  }
  if (needed.length) warnings.push(`${needed.length} أصل مستخدم في الطبقات مش مذكور في قايمة الأصول.`);
  return { ok: errors.length === 0, errors, warnings, checksum: checksumState, missingAssets: needed, layers: (doc?.layers || []).length };
}

// Format detection from the first bytes, not from the file name.
export function detectFormat(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const starts = (sig, offset = 0) => sig.every((v, i) => b[offset + i] === v);
  const text = () => {
    try { return new TextDecoder('utf-8', { fatal: false }).decode(b.slice(0, 512)).trim(); } catch { return ''; }
  };
  if (starts([0x89, 0x50, 0x4e, 0x47])) return { kind: 'png', nameAr: 'صورة PNG', nameEn: 'PNG image' };
  if (starts([0xff, 0xd8, 0xff])) return { kind: 'jpeg', nameAr: 'صورة JPEG', nameEn: 'JPEG image' };
  if (starts([0x47, 0x49, 0x46, 0x38])) return { kind: 'gif', nameAr: 'صورة GIF', nameEn: 'GIF image' };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return { kind: 'webp', nameAr: 'صورة WebP', nameEn: 'WebP image' };
  if (starts([0x25, 0x50, 0x44, 0x46])) return { kind: 'pdf', nameAr: 'ملف PDF', nameEn: 'PDF' };
  if (starts([0x67, 0x6c, 0x54, 0x46])) return { kind: 'glb', nameAr: 'موديل 3D (GLB)', nameEn: '3D model (GLB)' };
  const head = text();
  if (head.startsWith('{') || head.startsWith('[')) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(b));
      if (parsed?.app === SPEC.app) return { kind: 'project', nameAr: 'مشروع Pixexls', nameEn: 'Pixexls project', parsed };
      return { kind: 'json', nameAr: 'JSON (مش مشروع Pixexls)', nameEn: 'JSON (not a Pixexls project)', parsed };
    } catch {
      return { kind: 'json-broken', nameAr: 'JSON مقطوع', nameEn: 'broken JSON' };
    }
  }
  return { kind: 'unknown', nameAr: 'صيغة مش معروفة', nameEn: 'unknown format' };
}

// One writer at a time: Web Locks when the browser has them, a localStorage lease when it does not.
const LOCK_NAME = 'pixexls-project-lock';
const LEASE_MS = 12000;

// The release handle has to outlive the acquire call: with Web Locks the lock lives until the
// promise the callback returns settles, so releasing means settling it. Without this the panel's
// "release" button did nothing while the lock stayed held — the test caught exactly that.
let heldRelease = null;
let heldId = null;

export async function acquireLock(tabId) {
  const id = tabId || Math.random().toString(36).slice(2, 10);
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return new Promise((resolve) => {
      let settled = false;
      navigator.locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (!lock) { settled = true; resolve({ ok: false, holder: 'another tab' }); return undefined; }
        settled = true;
        heldId = id;
        resolve({ ok: true, id, via: 'web-locks' });
        return new Promise((release) => { heldRelease = release; });
      }).catch(() => { if (!settled) resolve({ ok: false, holder: 'unavailable' }); });
    });
  }
  try {
    const raw = localStorage.getItem(LOCK_NAME);
    const now = Date.now();
    if (raw) {
      const held = JSON.parse(raw);
      if (held && held.until > now && held.id !== id) return { ok: false, holder: held.id };
    }
    localStorage.setItem(LOCK_NAME, JSON.stringify({ id, until: now + LEASE_MS }));
    return { ok: true, id, via: 'lease' };
  } catch {
    return { ok: false, holder: 'storage-unavailable' };
  }
}

export function releaseLock(tabId) {
  if (heldRelease && (!tabId || tabId === heldId)) {
    const release = heldRelease;
    heldRelease = null;
    heldId = null;
    release();
    return { ok: true, released: true };
  }
  try {
    const raw = localStorage.getItem(LOCK_NAME);
    if (!raw) return { ok: true, released: false };
    const held = JSON.parse(raw);
    if (held && held.id === tabId) { localStorage.removeItem(LOCK_NAME); return { ok: true, released: true }; }
    return { ok: false, reason: 'notHolder' };
  } catch {
    return { ok: false, reason: 'storage-unavailable' };
  }
}

export function lockStatus() {
  if (heldId) return { held: true, id: heldId, until: null, via: 'web-locks' };
  try {
    const raw = localStorage.getItem(LOCK_NAME);
    if (!raw) return { held: false };
    const held = JSON.parse(raw);
    return { held: !!held && held.until > Date.now(), id: held?.id || null, until: held?.until || null };
  } catch {
    return { held: false };
  }
}
