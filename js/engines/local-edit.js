// Local edits (req. 20) — change one part of a picture without touching the rest.
//
// A whole-layer adjustment is the wrong tool when only the face needs lifting, only the sky needs a
// different hue, or the background needs a blur while the subject stays sharp. An edit here is
// stored on the layer as a region plus the values that apply inside it, so it re-renders with the
// document, can be removed later, and never bakes a mistake into the pixels.
import { adjustedCanvas } from './color-engine.js';
import { filteredCanvas } from './filter-engine.js';
import { makeCanvas } from './canvas-factory.js';

// Only what the colour engine actually implements: a slider that moves and changes nothing is
// exactly the kind of dead control this project does not ship.
export const LOCAL_ADJUST_KEYS = ['brightness', 'contrast', 'saturation', 'hue'];
export const LOCAL_FILTER_KEYS = ['blur'];

export function hasLocalEdits(layer) {
  return !!(layer && Array.isArray(layer.localEdits) && layer.localEdits.length);
}

export function emptyEditValues() {
  return { brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, feather: 12 };
}

// Doc-space points → the layer's own pixels. A rotated or scaled layer must not put the region
// somewhere else than the person drew it.
export function toLayerSpace(layer, points) {
  const cx = (layer.x || 0) + (layer.w || 0) / 2;
  const cy = (layer.y || 0) + (layer.h || 0) / 2;
  const rot = ((layer.rotation || 0) * Math.PI) / 180;
  const sx = layer.scaleX || 1;
  const sy = layer.scaleY || 1;
  const cos = Math.cos(-rot), sin = Math.sin(-rot);
  return (points || []).map((p) => {
    const dx = (p.x - cx) / (sx || 1);
    const dy = (p.y - cy) / (sy || 1);
    return {
      x: dx * cos - dy * sin + (layer.w || 0) / 2,
      y: dx * sin + dy * cos + (layer.h || 0) / 2
    };
  });
}

// The mask for one edit: white where the edit applies, transparent elsewhere, softened by `feather`.
export function regionMaskCanvas(layer, edit) {
  const w = Math.max(1, Math.round(layer.w || 1));
  const h = Math.max(1, Math.round(layer.h || 1));
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const shape = edit && edit.shape ? edit.shape : { kind: 'all' };
  const feather = Math.max(0, Math.min(200, Number(edit?.feather) || 0));
  ctx.save();
  if (feather) ctx.filter = `blur(${feather}px)`;
  ctx.fillStyle = '#ffffff';
  if (shape.kind === 'polygon' && Array.isArray(shape.points) && shape.points.length >= 3) {
    ctx.beginPath();
    shape.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  } else if (shape.kind === 'rect') {
    ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
  } else {
    // No region: the whole layer, which is still useful (and still undoable as one step).
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  if (edit && edit.inverted) {
    const inv = makeCanvas(w, h);
    const ictx = inv.getContext('2d');
    ictx.fillStyle = '#ffffff';
    ictx.fillRect(0, 0, w, h);
    ictx.globalCompositeOperation = 'destination-out';
    ictx.drawImage(canvas, 0, 0);
    return inv;
  }
  return canvas;
}

function applyValues(layer, edit, canvas) {
  const adjust = {};
  for (const key of LOCAL_ADJUST_KEYS) {
    const v = Number(edit?.[key]) || 0;
    if (v) adjust[key] = v;
  }
  const filters = {};
  for (const key of LOCAL_FILTER_KEYS) {
    const v = Number(edit?.[key]) || 0;
    if (v) filters[key] = v;
  }
  let out = canvas;
  if (Object.keys(adjust).length) {
    // A copy with no cached canvases, so the adjustment really recomputes for this region.
    out = adjustedCanvas({ rev: `local-${edit.id}`, adjust }, out);
  }
  if (Object.keys(filters).length) {
    out = filteredCanvas({ rev: `local-${edit.id}`, filters }, out);
  }
  return out;
}

// Composites every stored edit onto the layer's pixels, in the order they were applied.
export function localEditsApplied(layer, baseCanvas) {
  if (!hasLocalEdits(layer) || !baseCanvas) return baseCanvas;
  let out = baseCanvas;
  for (const edit of layer.localEdits) {
    if (!edit) continue;
    const adjusted = applyValues(layer, edit, out);
    if (adjusted === out) continue;
    const mask = regionMaskCanvas(layer, edit);
    const patch = makeCanvas(out.width, out.height);
    const pctx = patch.getContext('2d');
    pctx.drawImage(adjusted, 0, 0, out.width, out.height);
    pctx.globalCompositeOperation = 'destination-in';
    pctx.drawImage(mask, 0, 0, out.width, out.height);
    const merged = makeCanvas(out.width, out.height);
    const mctx = merged.getContext('2d');
    mctx.drawImage(out, 0, 0);
    mctx.drawImage(patch, 0, 0);
    out = merged;
  }
  return out;
}

export function describeEdit(edit, ar = true) {
  const bits = [];
  const push = (key, labelAr, labelEn, unit = '') => {
    const v = Number(edit?.[key]) || 0;
    if (v) bits.push(`${ar ? labelAr : labelEn} ${v > 0 && key !== 'brightness' && key !== 'contrast' && key !== 'hue' ? '+' : ''}${v}${unit}`);
  };
  push('brightness', 'سطوع', 'brightness');
  push('contrast', 'تباين', 'contrast');
  push('saturation', 'تشبع', 'saturation');
  push('hue', 'درجة اللون', 'hue', '°');
  push('blur', 'تنعيم', 'blur', 'px');
  const shape = edit?.shape?.kind === 'polygon' ? (ar ? 'منطقة مرسومة' : 'drawn region')
    : edit?.shape?.kind === 'rect' ? (ar ? 'مستطيل' : 'rectangle')
      : (ar ? 'الطبقة كلها' : 'whole layer');
  return `${shape}: ${bits.length ? bits.join(' · ') : (ar ? 'من غير تغيير' : 'no change')}`;
}
