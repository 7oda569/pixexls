// Before/after comparison (req. 158) — two pictures of the same artboard at the same scale, and a
// plain count of what actually moved between them. The rendering uses the real export path, so what
// is compared is what would be exported, not a preview of a different pipeline.
import { flatten } from './export-engine.js';

const SIDE = 520; // big enough to see, small enough to render on a phone in a frame

export function renderSide(doc, { max = SIDE } = {}) {
  if (!doc) return { ok: false, reason: 'noDoc' };
  const scale = Math.min(1, max / Math.max(doc.width || 1, doc.height || 1));
  try {
    const canvas = flatten(doc, { scale, opaque: false });
    return { ok: true, url: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, scale };
  } catch (err) {
    return { ok: false, reason: String((err && err.message) || err) };
  }
}

const box = (l) => ({ x: Math.round(l.x || 0), y: Math.round(l.y || 0), w: Math.round(l.w || 0), h: Math.round(l.h || 0) });

// A change list a person can read: what was added, removed, moved or resized, matched by layer id
// (the id survives save/load, so a version and the live document compare honestly).
export function compareDocs(before, after) {
  if (!before || !after) return { ok: false, reason: 'noDoc' };
  const b = new Map((before.layers || []).map((l) => [l.id, l]));
  const a = new Map((after.layers || []).map((l) => [l.id, l]));
  const added = [];
  const removed = [];
  const changed = [];
  for (const [id, layer] of a) if (!b.has(id)) added.push(layer.name || id);
  for (const [id, layer] of b) if (!a.has(id)) removed.push(layer.name || id);
  for (const [id, layer] of a) {
    const old = b.get(id);
    if (!old) continue;
    const o = box(old);
    const n = box(layer);
    const moved = o.x !== n.x || o.y !== n.y;
    const resized = o.w !== n.w || o.h !== n.h;
    const textChanged = String(old.text || '') !== String(layer.text || '');
    const hiddenChanged = (old.visible !== false) !== (layer.visible !== false);
    if (moved || resized || textChanged || hiddenChanged) {
      changed.push({
        name: layer.name || id,
        moved, resized, textChanged, hiddenChanged,
        from: o, to: n
      });
    }
  }
  const sizeChanged = before.width !== after.width || before.height !== after.height;
  return {
    ok: true,
    added, removed, changed,
    sizeChanged,
    beforeSize: { w: before.width, h: before.height },
    afterSize: { w: after.width, h: after.height },
    total: added.length + removed.length + changed.length + (sizeChanged ? 1 : 0)
  };
}

// One Arabic/English sentence for the summary line, with the numbers it is based on.
export function describeDiff(diff, lang = 'ar') {
  const ar = lang === 'ar';
  if (!diff || !diff.ok) return ar ? 'مفيش حاجة نقارنها' : 'Nothing to compare';
  if (!diff.total) return ar ? 'مفيش فرق: نفس الطبقات ونفس الأماكن ونفس المقاس.' : 'No difference: same layers, same positions, same size.';
  const parts = [];
  if (diff.added.length) parts.push(ar ? `${diff.added.length} طبقة اتضافت` : `${diff.added.length} added`);
  if (diff.removed.length) parts.push(ar ? `${diff.removed.length} اتشالت` : `${diff.removed.length} removed`);
  const moved = diff.changed.filter((c) => c.moved || c.resized).length;
  if (moved) parts.push(ar ? `${moved} اتحركت أو اتغيّر مقاسها` : `${moved} moved or resized`);
  const texts = diff.changed.filter((c) => c.textChanged).length;
  if (texts) parts.push(ar ? `${texts} نص اتغيّر` : `${texts} text changed`);
  const hidden = diff.changed.filter((c) => c.hiddenChanged).length;
  if (hidden) parts.push(ar ? `${hidden} اتخفت أو ظهرت` : `${hidden} shown or hidden`);
  if (diff.sizeChanged) parts.push(ar ? `مقاس اللوحة اتغيّر من ${diff.beforeSize.w}×${diff.beforeSize.h} لـ${diff.afterSize.w}×${diff.afterSize.h}` : `artboard changed from ${diff.beforeSize.w}×${diff.beforeSize.h} to ${diff.afterSize.w}×${diff.afterSize.h}`);
  return parts.join(ar ? ' · ' : ' · ');
}
