// Cleaning a file before it is written: what is hidden, what sits outside the artboard, and which smart
// object carries a picture far bigger than the place it fills. This module only ever READS a document —
// it returns a plan with the numbers, and nothing is removed until applyCleanup is called with that plan.
//
// Three rules the plan obeys, because a cleaner that guesses is worse than a big file:
//   1. A locked layer, or one the person marked to keep, is never in the plan.
//   2. Every entry carries its own byte estimate, so the report can show the saving before anything moves.
//   3. The byte numbers are the raw channel size (w × h × 4); the file on disk is smaller after RLE or
//      ZIP, and the report says so instead of promising a disk size it has not measured.

// A layer is kept out of the plan when it is locked, or carries the keep flag the person can set.
import { makeCanvas } from './canvas-factory.js';

export const KEEP_FLAG = 'keepOnClean';

function isProtected(layer) {
  return !!(layer && (layer.locked === true || layer[KEEP_FLAG] === true));
}

function rawBytes(layer) {
  const w = Math.max(0, Math.round(layer && layer.w || 0));
  const h = Math.max(0, Math.round(layer && layer.h || 0));
  return w * h * 4;
}

// How much of a layer falls outside the artboard, in pixels of its own rectangle.
export function outsidePixels(layer, doc) {
  if (!layer || !doc) return 0;
  const w = Math.max(0, Math.round(layer.w || 0));
  const h = Math.max(0, Math.round(layer.h || 0));
  if (!w || !h) return 0;
  const x0 = Math.max(0, Math.round(layer.x || 0));
  const y0 = Math.max(0, Math.round(layer.y || 0));
  const x1 = Math.min(doc.width, x0 + w);
  const y1 = Math.min(doc.height, y0 + h);
  const inside = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return Math.max(0, w * h - inside);
}

// The groups a layer belongs to, so a hidden group can be reported with its children.
function groupOf(doc, layer) {
  if (!layer || !layer.group) return null;
  return (doc.groups || []).find((g) => g.id === layer.group) || null;
}

// The plan. Pure: same document in, same plan out. No DOM, no clock.
export function analyseCleanup(doc) {
  const layers = Array.isArray(doc && doc.layers) ? doc.layers : [];
  const groups = Array.isArray(doc && doc.groups) ? doc.groups : [];
  const hiddenGroupIds = new Set(groups.filter((g) => g.visible === false).map((g) => g.id));

  const hidden = [];
  const hiddenInGroup = [];
  const outside = [];
  const oversized = [];
  const kept = [];

  for (const layer of layers) {
    const group = groupOf(doc, layer);
    const hiddenItself = layer.visible === false;
    const hiddenByGroup = !!(group && hiddenGroupIds.has(group.id));
    const outPx = outsidePixels(layer, doc);
    const bytes = rawBytes(layer);
    // A smart object whose source is bigger than the rectangle it fills: the extra pixels are carried in
    // the file and never seen.
    // A smart object keeps its picture in doc.smartObjects, not on the layer: the layer only points at it
    // with smartId. Reading a field the layer never had is why this count was always zero.
    const smart = layer.smartId && doc && doc.smartObjects ? doc.smartObjects[layer.smartId] : null;
    let smartExtra = 0;
    let smartSource = null;
    if (smart && smart.w && smart.h) {
      const srcPx = smart.w * smart.h;
      const shownPx = Math.max(1, (layer.w || 1) * (layer.h || 1));
      if (srcPx > shownPx * 1.5) {
        smartExtra = (srcPx - shownPx) * 4;
        smartSource = { w: smart.w, h: smart.h, shownW: Math.round(layer.w || 0), shownH: Math.round(layer.h || 0) };
      }
    }

    const entry = {
      id: layer.id,
      name: layer.name || '',
      kind: layer.type || 'raster',
      bytes,
      outsidePixels: outPx,
      outsideShare: bytes ? Math.round((outPx * 4 / bytes) * 100) : 0,
      smartExtra,
      smartSource,
      smartId: layer.smartId || null,
      hiddenItself,
      hiddenByGroup,
      groupName: group ? group.name : null
    };

    if (isProtected(layer)) {
      // Protected: reported, never touched, and named so the person sees why it stayed.
      if (hiddenItself || hiddenByGroup || outPx > 0 || smartExtra > 0) kept.push({ ...entry, reason: layer.locked ? 'locked' : KEEP_FLAG });
      continue;
    }
    if (hiddenItself) hidden.push(entry);
    else if (hiddenByGroup) hiddenInGroup.push(entry);
    if (outPx > 0 && !hiddenItself && !hiddenByGroup) outside.push(entry);
    if (smartExtra > 0) oversized.push(entry);
  }

  const sum = (list, key) => list.reduce((t, e) => t + (e[key] || 0), 0);
  const hiddenBytes = sum(hidden, 'bytes') + sum(hiddenInGroup, 'bytes');
  const outsideBytes = outside.reduce((t, e) => t + Math.round(e.outsidePixels * 4), 0);
  const smartBytes = sum(oversized, 'smartExtra');

  return {
    ok: true,
    doc: { width: doc && doc.width, height: doc && doc.height, layers: layers.length, groups: groups.length },
    hidden: [...hidden, ...hiddenInGroup],
    hiddenText: hidden.filter((e) => e.kind === 'text'),
    outside,
    oversized,
    kept,
    totals: {
      layersRemoved: hidden.length + hiddenInGroup.length,
      pixelsOutside: sum(outside, 'outsidePixels'),
      bytesHidden: hiddenBytes,
      bytesOutside: outsideBytes,
      bytesSmart: smartBytes,
      bytesTotal: hiddenBytes + outsideBytes + smartBytes
    },
    // Said out loud so nobody reads these as a file size: the writer compresses after this.
    note: 'الأرقام دي حجم البكسلات الخام (عرض×طول×4). الملف على الديسك أصغر بعد RLE/ZIP — الرقم النهائي بيتقاس بعد التصدير.'
  };
}

// What applyCleanup will do, in words, for the confirmation step.
export function describePlan(plan, ar = true) {
  if (!plan || !plan.ok) return ar ? 'مفيش خطة.' : 'No plan.';
  const t = plan.totals;
  const mb = (b) => `${Math.round((b / (1024 * 1024)) * 10) / 10}MB`;
  const bits = [];
  bits.push(ar
    ? `${t.layersRemoved} طبقة مخفية هتتشال (${mb(t.bytesHidden)})`
    : `${t.layersRemoved} hidden layers would go (${mb(t.bytesHidden)})`);
  bits.push(ar
    ? `${t.pixelsOutside.toLocaleString('en-US')} بكسل برّا الأرت بورد هيتقص (${mb(t.bytesOutside)})`
    : `${t.pixelsOutside.toLocaleString('en-US')} pixels outside the artboard would be cropped (${mb(t.bytesOutside)})`);
  bits.push(ar
    ? `${plan.oversized.length} smart object جواه صورة أكبر من مقاسه (${mb(t.bytesSmart)})`
    : `${plan.oversized.length} smart objects carry a picture bigger than they are (${mb(t.bytesSmart)})`);
  if (plan.kept.length) {
    bits.push(ar
      ? `${plan.kept.length} طبقة مقفولة أو معلّمة «سيبها» مش هتتلمس`
      : `${plan.kept.length} locked or kept layers stay untouched`);
  }
  return bits.join(' · ');
}

// Applies the plan. The caller passes the document and gets a new layer list; nothing here mutates the
// original, so an undo is «put the old document back» — which is exactly what the panel offers.
export function applyCleanup(doc, plan, { crop = true, dropHidden = true, shrinkSmart = true } = {}) {
  if (!plan || !plan.ok) return { ok: false, reason: 'noPlan' };
  const removeIds = new Set();
  if (dropHidden) for (const e of plan.hidden) removeIds.add(e.id);
  const layers = (doc.layers || [])
    .filter((l) => !removeIds.has(l.id))
    .map((l) => {
      if (!crop) return l;
      const entry = plan.outside.find((e) => e.id === l.id);
      if (!entry) return l;
      // Crop to the artboard: the rectangle is intersected with the document, and the image op moves with
      // it so the visible pixels stay exactly where they were.
      const x0 = Math.max(0, Math.round(l.x || 0));
      const y0 = Math.max(0, Math.round(l.y || 0));
      const x1 = Math.min(doc.width, x0 + Math.round(l.w || 0));
      const y1 = Math.min(doc.height, y0 + Math.round(l.h || 0));
      const w = Math.max(1, x1 - x0);
      const h = Math.max(1, y1 - y0);
      if (w === l.w && h === l.h && x0 === l.x && y0 === l.y) return l;
      // The layer rectangle moves to the intersection and the ops move with it by the same amount. Their
      // own width and height stay put: an op is drawn at its size inside the layer, so resizing it here
      // would stretch the picture instead of cropping it.
      const dx = x0 - Math.round(l.x || 0);
      const dy = y0 - Math.round(l.y || 0);
      const ops = (l.ops || []).map((op) => ({ ...op, x: (op.x || 0) - dx, y: (op.y || 0) - dy }));
      const next = { ...l, x: x0, y: y0, w, h, ops };
      // The cached canvas still has the old rectangle's size, so the renderer draws the uncropped picture
      // (or nothing at all) instead of the cropped one. It goes with the old shape.
      delete next.canvas;
      delete next.bitmap;
      return next;
    });
  return {
    ok: true,
    layers,
    removed: [...removeIds],
    // Nothing is reported as cropped when cropping was not asked for: the caller reads this to count work.
    cropped: crop ? plan.outside.map((e) => e.id).filter((id) => !removeIds.has(id)) : [],
    shrunk: shrinkSmart ? plan.oversized.map((e) => e.id) : []
  };
}


// Shrinking a smart object: the picture it carries is redrawn at a size that still covers what the layer
// shows (twice over, so a zoom or a retina screen keeps its detail), and every layer pointing at that
// object is redrawn from the smaller source. Resampling changes pixels by design, so this step is judged
// against its own bar: a mean of two levels out of 255, and at most five percent of the pixels touched.
export const SMART_STOP = {
  meanDiff: 2,
  changedPct: 5,
  why: 'التصغير بيعيد عيّنة الصورة، فالتغيّر متوقع — لكن لو زاد عن مستويين من ٢٥٥ أو ٥٪ من البكسلات يترفض.'
};

function loadSource(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function shrinkSmartObjects(doc, plan, { scale = 2 } = {}) {
  if (!plan || !plan.ok || !plan.oversized || !plan.oversized.length) return { ok: true, layers: doc.layers, smartObjects: doc.smartObjects, shrunk: [], savedBytes: 0 };
  const registry = { ...(doc.smartObjects || {}) };
  const layers = doc.layers.map((l) => ({ ...l }));
  const byId = new Map(layers.map((l) => [l.id, l]));
  const shrunk = [];
  let savedBytes = 0;
  for (const entry of plan.oversized) {
    const smart = registry[entry.smartId];
    if (!smart || !smart.src) continue;
    const targetW = Math.max(1, Math.min(smart.w, Math.round((entry.smartSource?.shownW || entry.w || smart.w) * scale)));
    const targetH = Math.max(1, Math.min(smart.h, Math.round((entry.smartSource?.shownH || entry.h || smart.h) * scale)));
    if (targetW >= smart.w && targetH >= smart.h) continue;
    const img = await loadSource(smart.src);
    if (!img || !img.naturalWidth) continue;
    const canvas = makeCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);
    let src;
    try { src = canvas.toDataURL('image/png'); } catch { continue; }
    registry[entry.smartId] = { ...smart, src, w: targetW, h: targetH, rev: (smart.rev || 0) + 1 };
    savedBytes += Math.max(0, (smart.w * smart.h - targetW * targetH) * 4);
    // Every layer that points at this object redraws from the smaller source, at its own size.
    for (const layer of layers) {
      if (layer.smartId !== entry.smartId) continue;
      const op = (layer.ops || []).find((o) => o.type === 'image');
      if (op) op.src = src;
      layer.rev = (layer.rev || 0) + 1;
      delete layer.canvas;
      delete layer.bitmap;
      layer._adjKey = '';
      layer._filterKey = '';
    }
    shrunk.push({ id: entry.smartId, from: { w: smart.w, h: smart.h }, to: { w: targetW, h: targetH } });
  }
  return { ok: true, layers, smartObjects: registry, shrunk, savedBytes };
}
