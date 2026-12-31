// Layer Engine — structure only: create / add / remove / reorder / duplicate / properties.
// Bitmaps live in the paint engine; the document engine owns serialization.
import { makeId } from './document-engine.js';
import { defaultEffects } from './effects-engine.js';

// The twelve separable modes plus the four non-separable ones the canvas implements natively
// (hue, saturation, color, luminosity). Without them a designer could not do the two most common
// colour-grading moves in Photoshop: paint colour on a luminosity layer, or lift saturation only.
export const BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion',
  'hue', 'saturation', 'color', 'luminosity'];

export const EMPTY_ADJUST = { brightness: 0, contrast: 0, saturation: 0, hue: 0, levels: null, curves: null };

function baseLayer(type, name, doc) {
  return {
    id: makeId('layer'),
    name,
    type,
    visible: true,
    locked: false,
    opacity: 1,
    blend: 'normal',
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    adjust: { ...EMPTY_ADJUST },
    group: null,
    groupHidden: false,
    effects: defaultEffects()
  };
}

export function createRasterLayer(doc, { name = 'Paint', w = null, h = null } = {}) {
  const layer = baseLayer('raster', name, doc);
  layer.w = w ?? doc.width;
  layer.h = h ?? doc.height;
  layer.ops = [];
  return layer;
}

export function createScene3dLayer(doc, { name = 'مجسم 3D', scene = null, w = null, h = null } = {}) {
  const layer = baseLayer('scene3d', name, doc);
  const size = Math.max(64, Math.min(w || Math.round(Math.min(doc.width, doc.height)), doc.width, doc.height));
  layer.w = size;
  layer.h = size;
  layer.x = Math.round((doc.width - layer.w) / 2);
  layer.y = Math.round((doc.height - layer.h) / 2);
  layer.scene = scene || {};
  return layer;
}

export function createTextLayer(doc, opts = {}) {
  const layer = baseLayer('text', opts.name || 'Text', doc);
  layer.text = opts.text ?? 'نص جديد';
  layer.font = opts.font || 'Cairo';
  layer.size = opts.size || 72;
  layer.color = opts.color || '#ffffff';
  layer.align = opts.align || 'center';
  layer.direction = opts.direction || 'rtl';
  layer.lineHeight = 1.35;
  layer.letterSpacing = 0;
  layer.verticalAlign = 'middle';
  layer.w = opts.w || Math.min(doc.width, 900);
  layer.h = opts.h || 300;
  layer.x = opts.x ?? Math.round((doc.width - layer.w) / 2);
  layer.y = opts.y ?? Math.round(doc.height / 2 - layer.h / 2);
  return layer;
}

export function createShapeLayer(doc, opts = {}) {
  const layer = baseLayer('shape', opts.name || 'Shape', doc);
  layer.shape = opts.shape || 'rect';
  layer.fill = opts.fill || '#e8b464';
  layer.stroke = opts.stroke || '#ffffff';
  layer.strokeWidth = opts.strokeWidth ?? 0;
  layer.radius = opts.radius ?? 0;
  layer.w = opts.w || Math.round(doc.width * 0.6);
  layer.h = opts.h || Math.round(doc.height * 0.25);
  layer.x = opts.x ?? Math.round((doc.width - layer.w) / 2);
  layer.y = opts.y ?? Math.round((doc.height - layer.h) / 2);
  return layer;
}

export function createPathLayer(doc, opts = {}) {
  const layer = baseLayer('path', opts.name || 'Path', doc);
  layer.nodes = opts.nodes || [];
  layer.closed = opts.closed === true;
  layer.fill = opts.fill || '#e8b464';
  layer.stroke = opts.stroke || '#ffffff';
  layer.strokeWidth = opts.strokeWidth ?? 0;
  layer.fillEnabled = opts.fillEnabled !== false;
  layer.w = doc.width;
  layer.h = doc.height;
  return layer;
}

export function uniqueName(doc, base) {
  const used = new Set(doc.layers.map((l) => l.name));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base} ${i}`)) i += 1;
  return `${base} ${i}`;
}

export function addLayer(doc, layer, index = null) {
  const at = index === null ? doc.layers.length : Math.max(0, Math.min(doc.layers.length, index));
  doc.layers.splice(at, 0, layer);
  doc.activeLayerId = layer.id;
  return layer;
}

export function findLayer(doc, id) {
  return doc.layers.find((l) => l.id === id) || null;
}

export function activeLayer(doc) {
  return findLayer(doc, doc.activeLayerId);
}

export function removeLayer(doc, id) {
  const i = doc.layers.findIndex((l) => l.id === id);
  if (i < 0) return null;
  const [removed] = doc.layers.splice(i, 1);
  if (doc.activeLayerId === id) {
    doc.activeLayerId = doc.layers[Math.min(i, doc.layers.length - 1)]?.id ?? null;
  }
  return removed;
}

// moveLayer: from/to are indices in the flat array (bottom = 0, top = last).
export function moveLayer(doc, from, to) {
  if (from === to || from < 0 || from >= doc.layers.length) return false;
  const to2 = Math.max(0, Math.min(doc.layers.length - 1, to));
  const [layer] = doc.layers.splice(from, 1);
  doc.layers.splice(to2, 0, layer);
  return true;
}

export function moveLayerById(doc, id, direction) {
  const i = doc.layers.findIndex((l) => l.id === id);
  if (i < 0) return false;
  return moveLayer(doc, i, i + (direction === 'up' ? 1 : -1));
}

export function duplicateLayer(doc, id) {
  const layer = findLayer(doc, id);
  if (!layer) return null;
  const copy = JSON.parse(JSON.stringify(layer));
  // JSON cannot carry a canvas: drop every cached canvas so it is rebuilt.
  for (const key of Object.keys(copy)) {
    if (key === 'canvas' || key === 'bitmap' || /Canvas$/.test(key)) delete copy[key];
  }
  delete copy._shapeKey;
  copy.id = makeId('layer');
  copy.name = uniqueName(doc, layer.name);
  copy.x += 24;
  copy.y += 24;
  const i = doc.layers.findIndex((l) => l.id === id);
  addLayer(doc, copy, i + 1);
  return copy;
}

// ---------- cross-page / cross-project layer clipboard ----------
// A layer is plain data apart from its cached canvases, so a JSON clone can move between
// pages and between projects. Groups travel with their members and get fresh ids on paste.
function plainLayer(layer) {
  const copy = JSON.parse(JSON.stringify(layer));
  // JSON cannot carry a canvas: drop every cached bitmap so it is rebuilt on paste.
  for (const key of Object.keys(copy)) {
    if (key === 'canvas' || key === 'bitmap' || /Canvas$/.test(key)) delete copy[key];
  }
  delete copy._shapeKey;
  return copy;
}

export function exportLayers(doc, ids = null) {
  const wanted = (ids && ids.length ? ids : [doc.activeLayerId]).filter(Boolean);
  const picked = doc.layers.filter((l) => wanted.includes(l.id));
  if (!picked.length) return null;
  const groupIds = [...new Set(picked.map((l) => l.group).filter(Boolean))];
  const groups = (doc.groups || []).filter((g) => groupIds.includes(g.id)).map((g) => ({ ...g }));
  return {
    kind: 'pixexls-layers',
    version: 1,
    from: { page: doc.activePage || 0, docName: doc.name || '' },
    groups,
    layers: picked.map(plainLayer)
  };
}

export function importLayers(doc, payload, { offset = 24 } = {}) {
  if (!payload || payload.kind !== 'pixexls-layers' || !Array.isArray(payload.layers) || !payload.layers.length) return [];
  if (!Array.isArray(doc.groups)) doc.groups = [];
  const groupMap = new Map();
  for (const g of payload.groups || []) {
    const fresh = { ...g, id: makeId('group'), name: uniqueGroupName(doc, g.name) };
    groupMap.set(g.id, fresh.id);
    doc.groups.push(fresh);
  }
  const created = [];
  for (const raw of payload.layers) {
    const copy = plainLayer(raw);
    copy.id = makeId('layer');
    copy.name = uniqueName(doc, raw.name || 'layer');
    copy.group = raw.group && groupMap.has(raw.group) ? groupMap.get(raw.group) : null;
    copy.x = Math.round((Number(copy.x) || 0) + offset);
    copy.y = Math.round((Number(copy.y) || 0) + offset);
    addLayer(doc, copy);
    created.push(copy);
  }
  return created;
}

// ---------- groups ----------
export function createGroup(doc, name) {
  const group = {
    id: makeId('group'),
    name: name || uniqueGroupName(doc, 'مجموعة'),
    visible: true,
    collapsed: false,
    // A group's own opacity and blend: the children keep theirs, and these multiply on top.
    opacity: 1,
    blend: 'normal'
  };
  if (!Array.isArray(doc.groups)) doc.groups = [];
  doc.groups.push(group);
  return group;
}

export function uniqueGroupName(doc, base) {
  const used = new Set((doc.groups || []).map((g) => g.name));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base} ${i}`)) i += 1;
  return `${base} ${i}`;
}

export function findGroup(doc, id) {
  return (doc.groups || []).find((g) => g.id === id) || null;
}

export function groupLayers(doc, groupId) {
  return doc.layers.filter((l) => l.group === groupId);
}

// The box an alignment works inside: the page for one layer, the selection's own bounding box for
// several — aligning three layers to the page edges would just stack them on the same edge.
export function selectionBounds(doc, ids) {
  const layers = doc.layers.filter((l) => ids.includes(l.id));
  if (!layers.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const l of layers) {
    left = Math.min(left, l.x);
    top = Math.min(top, l.y);
    right = Math.max(right, l.x + l.w);
    bottom = Math.max(bottom, l.y + l.h);
  }
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// Align every listed layer inside the page (one layer) or inside the selection (several).
export function alignLayers(doc, ids, mode, target = null) {
  const layers = doc.layers.filter((l) => ids.includes(l.id));
  if (!layers.length) return 0;
  const box = target === 'canvas' || layers.length < 2
    ? { left: 0, top: 0, right: doc.width, bottom: doc.height, width: doc.width, height: doc.height }
    : selectionBounds(doc, ids);
  if (!box) return 0;
  for (const layer of layers) {
    if (mode === 'left') layer.x = Math.round(box.left);
    else if (mode === 'hcenter') layer.x = Math.round(box.left + (box.width - layer.w) / 2);
    else if (mode === 'right') layer.x = Math.round(box.right - layer.w);
    else if (mode === 'top') layer.y = Math.round(box.top);
    else if (mode === 'vcenter') layer.y = Math.round(box.top + (box.height - layer.h) / 2);
    else if (mode === 'bottom') layer.y = Math.round(box.bottom - layer.h);
  }
  return layers.length;
}

// Equal GAPS between neighbours (not equal centres): the edges end up the same distance apart,
// which is what "مسافات متساوية" means to a designer laying out a row.
export function spaceEvenly(doc, ids, axis) {
  const layers = doc.layers.filter((l) => ids.includes(l.id));
  if (layers.length < 3) return { ok: false, reason: 'needThreeLayers' };
  const horizontal = axis === 'h';
  const sorted = [...layers].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = horizontal
    ? (last.x + last.w) - first.x
    : (last.y + last.h) - first.y;
  const used = sorted.reduce((sum, l) => sum + (horizontal ? l.w : l.h), 0);
  const gap = (span - used) / (sorted.length - 1);
  let cursor = horizontal ? first.x + first.w : first.y + first.h;
  for (let i = 1; i < sorted.length - 1; i++) {
    cursor += gap;
    if (horizontal) sorted[i].x = Math.round(cursor);
    else sorted[i].y = Math.round(cursor);
    cursor += horizontal ? sorted[i].w : sorted[i].h;
  }
  return { ok: true, count: sorted.length, gap: Math.round(gap) };
}

// Spread the middle layers evenly between the first and last one.
export function distributeLayers(doc, ids, axis) {
  const layers = doc.layers.filter((l) => ids.includes(l.id));
  if (layers.length < 3) return 0;
  const horizontal = axis === 'h';
  const sorted = [...layers].sort((a, b) => (horizontal ? (a.x + a.w / 2) - (b.x + b.w / 2) : (a.y + a.h / 2) - (b.y + b.h / 2)));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const startC = horizontal ? first.x + first.w / 2 : first.y + first.h / 2;
  const endC = horizontal ? last.x + last.w / 2 : last.y + last.h / 2;
  const step = (endC - startC) / (sorted.length - 1);
  sorted.forEach((layer, i) => {
    if (i === 0 || i === sorted.length - 1) return;
    const c = startC + step * i;
    if (horizontal) layer.x = Math.round(c - layer.w / 2);
    else layer.y = Math.round(c - layer.h / 2);
  });
  return sorted.length;
}

export function setLayerProps(layer, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'id' || k === 'type' || k === 'ops') continue;
    layer[k] = v;
  }
  return layer;
}
