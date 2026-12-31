// Document Engine — owns the document model, presets and serialization.
// Everything here is plain JSON so it can be saved to IndexedDB or exported (req. 215/276).
import { cloneDoc } from '../core/clone.js';
import { defaultEffects } from './effects-engine.js';

import { migrateDocument } from './doc-migrations.js';

export const DOC_VERSION = 2; // bumped with the migration layer (req. 142)

export const PRESETS = [
  { id: 'ig-post', ar: 'منشور إنستجرام', en: 'Instagram post', w: 1080, h: 1080 },
  { id: 'ig-story', ar: 'ستوري / ريلز', en: 'Story / Reels', w: 1080, h: 1920 },
  { id: 'ig-portrait', ar: 'منشور طولي', en: 'Portrait post', w: 1080, h: 1350 },
  { id: 'fb-cover', ar: 'غلاف فيسبوك', en: 'Facebook cover', w: 1640, h: 856 },
  { id: 'x-post', ar: 'منشور X', en: 'X post', w: 1600, h: 900 },
  { id: 'yt-thumb', ar: 'صورة يوتيوب', en: 'YouTube thumbnail', w: 1280, h: 720 },
  { id: 'a4-print', ar: 'A4 طباعة', en: 'A4 print', w: 2480, h: 3508 },
  { id: 'a5-print', ar: 'A5 طباعة', en: 'A5 print', w: 1748, h: 2480 },
  { id: 'square-2000', ar: 'مربع ٢٠٠٠', en: 'Square 2000', w: 2000, h: 2000 },
  { id: 'phone-screen', ar: 'شاشة موبايل', en: 'Phone screen', w: 1080, h: 2340 }
];

export const MIN_DIM = 16;
export const MAX_DIM = 5000;

let counter = 0;
export function makeId(prefix = 'id') {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function clampDim(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_DIM, Math.max(MIN_DIM, n));
}

export function createDocument({ name = 'Untitled', width = 1080, height = 1080, background = 'transparent', backgroundColor = '#ffffff', gradient = null } = {}) {
  const w = clampDim(width) ?? 1080;
  const h = clampDim(height) ?? 1080;
  const doc = {
    version: DOC_VERSION,
    id: makeId('doc'),
    name: String(name || 'Untitled').slice(0, 80),
    width: w,
    height: h,
    background: background === 'color' ? 'color' : background === 'gradient' ? 'gradient' : 'transparent',
    backgroundColor: normalizeColor(backgroundColor),
    gradient: gradient || null,
    layers: [],
    groups: [],
    activeLayerId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  return doc;
}

export function normalizeColor(value) {
  if (typeof value !== 'string') return '#ffffff';
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
  }
  if (/^rgba?\(/i.test(v)) return v;
  return '#ffffff';
}

export function touch(doc) {
  doc.updatedAt = new Date().toISOString();
  return doc;
}

export function duplicateDocument(doc, name) {
  const copy = cloneDoc(doc);
  copy.id = makeId('doc');
  copy.name = name || `${doc.name} copy`;
  copy.createdAt = copy.updatedAt = new Date().toISOString();
  // fresh ids for layers so history/selection never collide across documents
  const map = new Map();
  for (const layer of copy.layers) {
    const old = layer.id;
    layer.id = makeId('layer');
    map.set(old, layer.id);
  }
  copy.activeLayerId = map.get(doc.activeLayerId) ?? copy.layers[0]?.id ?? null;
  return copy;
}

// Validation on import (req. 216/285): never trust a stored project blindly.
export function validateDocument(input) {
  // An older file is upgraded before it is checked: a missing field is a version, not corruption.
  const { doc: migrated, from, applied, tooNew } = migrateDocument(input);
  const raw = migrated;
  if (!raw || typeof raw !== 'object') throw new Error('not a document');
  // A file that says its document is 0 or negative pixels is corrupt, not small:
  // clamping it to the minimum would silently open a document nobody drew.
  const rawW = Number(raw.width), rawH = Number(raw.height);
  if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW < 1 || rawH < 1) throw new Error('bad size');
  const w = clampDim(rawW);
  const h = clampDim(rawH);
  if (!w || !h) throw new Error('bad size');
  if (!Array.isArray(raw.layers)) throw new Error('bad layers');
  const doc = {
    version: DOC_VERSION,
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId('doc'),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : 'Untitled',
    width: w,
    height: h,
    background: raw.background === 'color' ? 'color' : raw.background === 'gradient' ? 'gradient' : 'transparent',
    backgroundColor: normalizeColor(raw.backgroundColor),
    // Animated grain is a timeline property (it changes per frame), not a layer filter.
    fxGrain: Math.max(0, Math.min(100, Number(raw.fxGrain) || 0)),
    audioTracks: (Array.isArray(raw.audioTracks) ? raw.audioTracks : (raw.audio && raw.audio.src ? [raw.audio] : []))
      .filter((t) => t && typeof t.src === 'string' && t.src.startsWith('data:audio/'))
      .slice(0, 4)
      .map((t, i) => ({
        id: String(t.id || `track-${i + 1}`).slice(0, 40),
        src: t.src,
        name: String(t.name || 'audio').slice(0, 80),
        type: String(t.type || 'audio/mpeg'),
        volume: Math.max(0, Math.min(1, Number(t.volume ?? 1))),
        duration: Math.max(0, Number(t.duration) || 0),
        trimStart: Math.max(0, Number(t.trimStart) || 0),
        trimEnd: t.trimEnd == null ? null : Math.max(0, Number(t.trimEnd) || 0),
        fadeIn: Math.max(0, Number(t.fadeIn) || 0),
        fadeOut: Math.max(0, Number(t.fadeOut) || 0),
        offsetMs: Math.max(0, Math.min(10000, Number(t.offsetMs) || 0))
      })),
    audio: raw.audio && typeof raw.audio.src === 'string' && raw.audio.src.startsWith('data:audio/') ? {
      src: raw.audio.src,
      name: String(raw.audio.name || 'audio').slice(0, 80),
      type: String(raw.audio.type || 'audio/mpeg'),
      volume: Math.max(0, Math.min(1, Number(raw.audio.volume ?? 1))),
      trimStart: Math.max(0, Number(raw.audio.trimStart) || 0),
      trimEnd: raw.audio.trimEnd == null ? null : Math.max(0, Number(raw.audio.trimEnd) || 0),
      fadeIn: Math.max(0, Number(raw.audio.fadeIn) || 0),
      fadeOut: Math.max(0, Number(raw.audio.fadeOut) || 0),
      offsetMs: Math.max(0, Math.min(10000, Number(raw.audio.offsetMs) || 0)),
      duration: Math.max(0, Number(raw.audio.duration) || 0)
    } : null,
    frames: Array.isArray(raw.frames)
      ? raw.frames.filter((f) => f && f.snap).map((f) => ({ id: String(f.id || ''), name: String(f.name || ''), duration: Math.max(50, Math.min(5000, Number(f.duration) || 200)), snap: f.snap }))
      : [],
    gradient: raw.gradient && raw.gradient.from && raw.gradient.to
      ? { type: raw.gradient.type === 'radial' ? 'radial' : 'linear', angle: Number(raw.gradient.angle) || 0, from: raw.gradient.from, to: raw.gradient.to }
      : null,
    layers: raw.layers.filter((l) => l && typeof l === 'object').map(sanitizeLayer),
    groups: sanitizeGroups(raw.groups),
    // A reference image the user attached for comparison. It travels with the project, and it is
    // never drawn into the document — comparison only reads it.
    // Pages: each page keeps its own layers and groups. The active page's layers are doc.layers,
    // so everything that already works on doc.layers keeps working unchanged.
    pages: sanitizePages(raw.pages),
    // Print bleed in pixels: the artwork is drawn inside, and the export adds this much around it.
    guides: (Array.isArray(raw.guides) ? raw.guides : [])
      .filter((g) => g && (g.axis === 'x' || g.axis === 'y') && Number.isFinite(Number(g.pos)))
      .slice(0, 60)
      .map((g, i) => ({
        id: String(g.id || `guide-${i + 1}`),
        axis: g.axis,
        pos: Math.max(0, Math.round(Number(g.pos)))
      })),
    bleed: {
      top: Math.max(0, Math.min(400, num(raw.bleed && raw.bleed.top, 0))),
      right: Math.max(0, Math.min(400, num(raw.bleed && raw.bleed.right, 0))),
      bottom: Math.max(0, Math.min(400, num(raw.bleed && raw.bleed.bottom, 0))),
      left: Math.max(0, Math.min(400, num(raw.bleed && raw.bleed.left, 0)))
    },
    // Reopening a project lands on the page the user was on, not always on page one.
    activePage: (() => {
      const list = sanitizePages(raw.pages);
      if (!list) return 0;
      return Math.max(0, Math.min(list.length - 1, num(raw.activePage, 0)));
    })(),
    reference: raw.reference && typeof raw.reference.src === 'string' && /^data:image\//.test(raw.reference.src)
      ? {
        src: raw.reference.src,
        name: String(raw.reference.name || 'reference').slice(0, 80),
        w: Math.max(1, Math.min(5000, num(raw.reference.w, 1))),
        h: Math.max(1, Math.min(5000, num(raw.reference.h, 1))),
        addedAt: String(raw.reference.addedAt || new Date().toISOString())
      }
      : null,
    // Reference collections (req. 248) are part of the project: without this line they would be written
    // on save and dropped on load, which is exactly what the first version of the test caught.
    referenceCollections: sanitizeReferenceCollections(raw.referenceCollections),
    smartObjects: sanitizeSmartRegistry(raw.smartObjects),
    smartLayout: sanitizeSmartLayout(raw.smartLayout),
    resizeBase: raw.resizeBase && Number(raw.resizeBase.width) > 0 && Number(raw.resizeBase.height) > 0
      ? { width: Math.round(Number(raw.resizeBase.width)), height: Math.round(Number(raw.resizeBase.height)) }
      : null,
    activeLayerId: null,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
  // a layer can only point at a group that still exists
  const groupIds = new Set(doc.groups.map((g) => g.id));
  for (const layer of doc.layers) {
    if (layer.group && !groupIds.has(layer.group)) { layer.group = null; layer.groupHidden = false; }
  }
  doc.activeLayerId = doc.layers.some((l) => l.id === raw.activeLayerId)
    ? raw.activeLayerId
    : doc.layers[doc.layers.length - 1]?.id ?? null;
  // Informational only: what was upgraded on the way in. Not part of the saved model.
  if (applied.length) doc.migration = { from, to: doc.version, steps: applied.map((a) => a.name) };
  // A file written by a newer build: nothing to upgrade, but the person is told rather than left to
  // discover on their own that a newer field quietly did not survive.
  else if (tooNew) doc.migration = { from, to: doc.version, steps: [], tooNew: true };
  return doc;
}

const BLENDS = new Set(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'hue', 'saturation', 'color', 'luminosity',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion']);

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

// A page is a saved set of layers + groups. Page one is always the page being edited.
export function sanitizePages(raw) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const pages = raw.slice(0, 40).map((p, i) => ({
    id: String(p && p.id || `page-${i + 1}`),
    name: String(p && p.name || `صفحة ${i + 1}`).slice(0, 40),
    layers: Array.isArray(p && p.layers) ? p.layers.filter((l) => l && typeof l === 'object').map(sanitizeLayer) : [],
    groups: sanitizeGroups(p && p.groups)
  }));
  return pages;
}

export function sanitizeSmartRegistry(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, entry] of Object.entries(raw).slice(0, 200)) {
    if (!entry || typeof entry.src !== 'string') continue;
    out[String(id)] = {
      src: entry.src,
      w: Math.min(5000, Math.max(1, num(entry.w, 1))),
      h: Math.min(5000, Math.max(1, num(entry.h, 1))),
      rev: num(entry.rev, 0)
    };
  }
  return out;
}

function sanitizeGroups(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((g) => g && typeof g === 'object' && typeof g.id === 'string' && g.id)
    .slice(0, 200)
    .map((g) => ({
      id: g.id,
      name: typeof g.name === 'string' && g.name ? g.name.slice(0, 60) : 'Group',
      visible: g.visible !== false,
      collapsed: g.collapsed === true
    }));
}

export function sanitizeEffects(raw) {
  const d = defaultEffects();
  if (!raw || typeof raw !== 'object') return d;
  const numOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const sh = raw.shadow || {};
  const st = raw.stroke || {};
  const gl = raw.glow || {};
  return {
    shadow: {
      on: sh.on === true,
      color: normalizeColor(sh.color || d.shadow.color),
      blur: Math.min(120, Math.max(0, numOr(sh.blur, d.shadow.blur))),
      dx: Math.min(300, Math.max(-300, numOr(sh.dx, d.shadow.dx))),
      dy: Math.min(300, Math.max(-300, numOr(sh.dy, d.shadow.dy))),
      opacity: Math.min(1, Math.max(0, numOr(sh.opacity, d.shadow.opacity)))
    },
    stroke: {
      on: st.on === true,
      color: normalizeColor(st.color || d.stroke.color),
      width: Math.min(60, Math.max(1, numOr(st.width, d.stroke.width)))
    },
    glow: {
      on: gl.on === true,
      color: normalizeColor(gl.color || d.glow.color),
      blur: Math.min(120, Math.max(0, numOr(gl.blur, d.glow.blur))),
      opacity: Math.min(1, Math.max(0, numOr(gl.opacity, d.glow.opacity)))
    }
  };
}

// A scene keeps geometry arrays and image data URLs, so every part is bounded here: a hostile or
// broken project must not be able to freeze the renderer.
function sanitizeKeys(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 400)
    .filter((k) => k && Number.isFinite(Number(k.t)))
    .map((k) => ({
      t: Math.max(0, Math.round(num(k.t, 0))),
      x: num(k.x, 0),
      y: num(k.y, 0),
      rotation: num(k.rotation, 0),
      opacity: Math.min(1, Math.max(0, num(k.opacity, 1))),
      scaleX: Math.min(20, Math.max(0.01, num(k.scaleX, 1))),
      scaleY: Math.min(20, Math.max(0.01, num(k.scaleY, 1))),
      brightness: Math.min(100, Math.max(-100, num(k.brightness, 0))),
      contrast: Math.min(100, Math.max(-100, num(k.contrast, 0))),
      saturation: Math.min(100, Math.max(-100, num(k.saturation, 0))),
      ease: ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'bezier'].includes(k.ease) ? k.ease : 'linear',
      bezier: Array.isArray(k.bezier) && k.bezier.length === 4
        ? k.bezier.map((v) => Math.min(1, Math.max(0, num(v, 0))))
        : undefined
    }))
    .sort((a, b) => a.t - b.t);
}

function sanitizeScene(raw) {
  const s = (raw && typeof raw === 'object') ? raw : {};
  const out = {
    mesh: ['cube', 'sphere', 'torus'].includes(s.mesh) ? s.mesh : 'cube',
    color: normalizeColor(s.color || '#7c5cff'),
    env: Math.min(1, Math.max(0, num(s.env, 0.45))),
    roughness: Math.min(1, Math.max(0, num(s.roughness, 0.35))),
    metalness: Math.min(1, Math.max(0, num(s.metalness, 0))),
    normalScale: Math.min(4, Math.max(0, num(s.normalScale, 1))),
    rotX: num(s.rotX, 0.35),
    rotY: num(s.rotY, 0.6),
    zoom: Math.min(20, Math.max(0.5, num(s.zoom, 3.1))),
    geometry: null,
    vertexEdits: [],
    editRev: 0,
    textures: {},
    anim: {
      autoRotate: s.anim ? s.anim.autoRotate !== false : true,
      axis: s.anim && s.anim.axis === 'x' ? 'x' : 'y',
      speedDeg: Math.min(720, Math.max(0, num(s.anim && s.anim.speedDeg, 60))),
      durationMs: Math.min(600000, Math.max(200, num(s.anim && s.anim.durationMs, 3000))),
      keys: []
    }
  };
  const g = s.geometry;
  if (g && Array.isArray(g.positions) && g.positions.length && g.positions.length <= 900000
    && Array.isArray(g.normals) && g.normals.length === g.positions.length) {
    out.geometry = {
      positions: g.positions.map((v) => num(v, 0)),
      normals: g.normals.map((v) => num(v, 0)),
      uvs: Array.isArray(g.uvs) && g.uvs.length === (g.positions.length / 3) * 2 ? g.uvs.map((v) => num(v, 0)) : null
    };
  }
  // Dragged vertices: a position key plus a bounded displacement, at most 4000 of them.
  const edits = Array.isArray(s.vertexEdits) ? s.vertexEdits : [];
  out.vertexEdits = edits.slice(0, 4000).filter((e) => e && typeof e.p === 'string' && Array.isArray(e.d) && e.d.length === 3)
    .map((e) => ({ p: e.p.slice(0, 80), d: e.d.map((v) => Math.max(-2, Math.min(2, num(v, 0)))) }));
  out.editRev = Math.max(0, Math.round(num(s.editRev, 0)));
  const tex = (s.textures && typeof s.textures === 'object') ? s.textures : {};
  for (const key of ['base', 'normal', 'env']) {
    const v = tex[key];
    if (typeof v === 'string' && v.startsWith('data:image/') && v.length < 12 * 1024 * 1024) out.textures[key] = v;
  }
  const keys = s.anim && Array.isArray(s.anim.keys) ? s.anim.keys : [];
  out.anim.keys = keys.slice(0, 60).filter((k) => k && Number.isFinite(Number(k.t))).map((k) => ({
    t: Math.max(0, Math.round(num(k.t, 0))),
    rotX: num(k.rotX, 0.35),
    rotY: num(k.rotY, 0.6),
    zoom: Math.min(20, Math.max(0.5, num(k.zoom, 3.1))),
    scale: Math.min(10, Math.max(0.05, num(k.scale, 1)))
  })).sort((a, b) => a.t - b.t);
  return out;
}

// The geometry a layer had before content scaling started (see resizeDocument). Saved with the layer
// so undo/redo and a reopened project both know what "the original size" was.
export function sanitizeLayerBase(b) {
  if (!b || typeof b !== 'object') return null;
  const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    x: n(b.x), y: n(b.y), w: Math.max(1, n(b.w, 1)), h: Math.max(1, n(b.h, 1)),
    size: b.size == null ? null : Math.max(1, n(b.size, 12)),
    strokeWidth: b.strokeWidth == null ? null : Math.max(0, n(b.strokeWidth, 0)),
    ops: Array.isArray(b.ops) ? b.ops : null,
    maskOps: Array.isArray(b.maskOps) ? b.maskOps : null
  };
}

function sanitizeLayer(l) {
  const type = ['raster', 'text', 'shape', 'path', 'video', 'scene3d'].includes(l.type) ? l.type : 'raster';
  const layer = {
    id: typeof l.id === 'string' && l.id ? l.id : makeId('layer'),
    base: sanitizeLayerBase(l.base),
    name: typeof l.name === 'string' && l.name ? l.name.slice(0, 60) : type,
    type,
    visible: l.visible !== false,
    locked: l.locked === true,
    opacity: Math.min(1, Math.max(0, num(l.opacity, 1))),
    blend: BLENDS.has(l.blend) ? l.blend : 'normal',
    x: num(l.x, 0),
    y: num(l.y, 0),
    rotation: num(l.rotation, 0),
    scaleX: Math.min(20, Math.max(0.01, num(l.scaleX, 1))),
    scaleY: Math.min(20, Math.max(0.01, num(l.scaleY, 1))),
    adjust: sanitizeAdjust(l.adjust),
    smartId: typeof l.smartId === 'string' && l.smartId ? l.smartId : null,
    filters: sanitizeFilters(l.filters),
    mask: sanitizeMask(l.mask),
    group: typeof l.group === 'string' && l.group ? l.group : null,
    groupHidden: l.groupHidden === true,
    // Clipped to another layer's shape; the id must survive save/load or the clip silently vanishes.
    clipTo: typeof l.clipTo === 'string' && l.clipTo ? l.clipTo : null,
    effects: sanitizeEffects(l.effects),
    // Keys on any layer type: bounded, sorted, and only the properties that move.
    keys: sanitizeKeys(l.keys)
  };
  if (type === 'raster') {
    layer.w = clampDim(l.w) ?? 1080;
    layer.h = clampDim(l.h) ?? 1080;
    layer.ops = Array.isArray(l.ops) ? l.ops.filter((op) => op && typeof op.type === 'string').map(sanitizeOp) : [];
  } else if (type === 'scene3d') {
    // A live 3D layer: the scene (mesh or imported geometry, materials, textures, motion) has to
    // survive save/load and the per-frame snapshots the video export takes.
    layer.w = clampDim(l.w) ?? 512;
    layer.h = clampDim(l.h) ?? 512;
    layer.scene = sanitizeScene(l.scene);
  } else if (type === 'video') {
    // A clip lives in IndexedDB; the layer only carries its id, the trim and the playback flags.
    layer.w = clampDim(l.w) ?? 640;
    layer.h = clampDim(l.h) ?? 360;
    layer.assetId = typeof l.assetId === 'string' && l.assetId ? l.assetId : null;
    layer.poster = typeof l.poster === 'string' && l.poster.startsWith('data:image') ? l.poster : null;
    layer.duration = Math.max(0, num(l.duration, 0));
    layer.trimStart = Math.max(0, num(l.trimStart, 0));
    layer.trimEnd = Math.max(0, num(l.trimEnd, 0));
    layer.loop = l.loop !== false;
    layer.muted = l.muted !== false;
    layer.playOnOpen = l.playOnOpen === true;
    if (!layer.assetId) { layer.type = 'raster'; layer.ops = []; }
  } else if (type === 'text') {
    layer.text = typeof l.text === 'string' ? l.text.slice(0, 2000) : 'نص';
    layer.font = typeof l.font === 'string' ? l.font : 'Cairo';
    layer.size = Math.min(400, Math.max(6, num(l.size, 64)));
    layer.color = normalizeColor(l.color);
    layer.align = ['left', 'center', 'right'].includes(l.align) ? l.align : 'center';
    layer.direction = l.direction === 'ltr' ? 'ltr' : 'rtl';
    layer.lineHeight = Math.min(3, Math.max(0.8, num(l.lineHeight, 1.35)));
    layer.letterSpacing = Math.min(100, Math.max(-20, num(l.letterSpacing, 0)));
    layer.verticalAlign = ['top', 'middle', 'bottom'].includes(l.verticalAlign) ? l.verticalAlign : 'middle';
    layer.bold = l.bold === true;
    layer.italic = l.italic === true;
    layer.runs = Array.isArray(l.runs) ? l.runs
      .filter((r) => r && num(r.start, -1) >= 0 && num(r.end, 0) > num(r.start, 0))
      .slice(0, 200)
      .map((r) => ({
        start: Math.round(num(r.start, 0)),
        end: Math.round(num(r.end, 0)),
        bold: r.bold === true,
        italic: r.italic === true,
        color: r.color ? normalizeColor(r.color) : null,
        size: r.size ? Math.min(400, Math.max(6, num(r.size, 64))) : null
      })) : [];
    layer.w = clampDim(l.w) ?? 1080;
    layer.h = clampDim(l.h) ?? 400;
  } else if (type === 'path') {
    layer.nodes = Array.isArray(l.nodes) ? l.nodes.slice(0, 2000).map((n) => ({
      x: num(n.x, 0), y: num(n.y, 0),
      inX: num(n.inX, 0), inY: num(n.inY, 0),
      outX: num(n.outX, 0), outY: num(n.outY, 0),
      smooth: n.smooth !== false
    })) : [];
    layer.closed = l.closed === true;
    layer.fill = normalizeColor(l.fill);
    layer.stroke = normalizeColor(l.stroke);
    layer.strokeWidth = Math.min(200, Math.max(0, num(l.strokeWidth, 0)));
    layer.fillEnabled = l.fillEnabled !== false;
    layer.w = clampDim(l.w) ?? 1080;
    layer.h = clampDim(l.h) ?? 1080;
  } else {
    layer.shape = ['rect', 'ellipse', 'line'].includes(l.shape) ? l.shape : 'rect';
    layer.fill = normalizeColor(l.fill);
    layer.stroke = normalizeColor(l.stroke);
    layer.strokeWidth = Math.min(200, Math.max(0, num(l.strokeWidth, 0)));
    layer.radius = Math.min(400, Math.max(0, num(l.radius, 0)));
    layer.w = clampDim(l.w) ?? 400;
    layer.h = clampDim(l.h) ?? 400;
  }
  return layer;
}

function sanitizeOp(op) {
  if (op.type === 'image') return { type: 'image', src: String(op.src || ''), x: num(op.x, 0), y: num(op.y, 0), w: num(op.w, 0), h: num(op.h, 0) };
  if (op.type === 'clear') return { type: 'clear' };
  if (op.type === 'clone' || op.type === 'heal') {
    return {
      type: op.type,
      size: Math.min(400, Math.max(1, num(op.size, 90))),
      hardness: Math.min(1, Math.max(0, num(op.hardness, 0.6))),
      opacity: Math.min(1, Math.max(0, num(op.opacity, 1))),
      offsetX: num(op.offsetX, 0),
      offsetY: num(op.offsetY, 0),
      points: Array.isArray(op.points) ? op.points.map((p) => ({ x: num(p.x, 0), y: num(p.y, 0) })) : []
    };
  }
  return {
    type: op.type === 'eraser' ? 'eraser' : 'brush',
    color: normalizeColor(op.color),
    size: Math.min(400, Math.max(1, num(op.size, 24))),
    hardness: Math.min(1, Math.max(0, num(op.hardness, 1))),
    opacity: Math.min(1, Math.max(0, num(op.opacity, 1))),
    points: Array.isArray(op.points) ? op.points.map((p) => ({ x: num(p.x, 0), y: num(p.y, 0) })) : []
  };
}

export function sanitizeFilters(f) {
  const out = { blur: 0, sharpen: 0, glow: 0, noise: 0, vignette: 0, motion: 0, motionAngle: 0, gradMap: 0, gradFrom: '#1b1b3a', gradTo: '#e8b464', denoise: 0, clarity: 0, chroma: 0, disp: 0 };
  if (!f || typeof f !== 'object') return out;
  for (const k of ['blur', 'sharpen', 'glow', 'noise', 'vignette', 'motion', 'gradMap', 'denoise', 'clarity', 'chroma', 'disp']) {
    out[k] = Math.min(100, Math.max(0, num(f[k], 0)));
  }
  out.motionAngle = Math.min(360, Math.max(0, num(f.motionAngle, 0)));
  out.gradFrom = normalizeColor(f.gradFrom);
  out.gradTo = normalizeColor(f.gradTo);
  return out;
}

export function sanitizeMask(m) {
  if (!m || typeof m !== 'object') return null;
  const ops = Array.isArray(m.ops) ? m.ops.filter((op) => op && typeof op.type === 'string').map((op) => {
    if (op.type === 'image') return { type: 'image', mode: op.mode === 'show' ? 'show' : 'hide', src: String(op.src || '') };
    if (op.type === 'reset') return { type: 'reset' };
    return {
      type: 'brush',
      color: op.color === 'hide' ? 'hide' : 'show',
      size: Math.min(400, Math.max(1, num(op.size, 30))),
      hardness: Math.min(1, Math.max(0, num(op.hardness, 0.8))),
      opacity: Math.min(1, Math.max(0, num(op.opacity, 1))),
      points: Array.isArray(op.points) ? op.points.map((p) => ({ x: num(p.x, 0), y: num(p.y, 0) })) : []
    };
  }) : [];
  return { enabled: m.enabled !== false, invert: m.invert === true, ops, rev: num(m.rev, 0) };
}

export function sanitizeAdjust(a) {
  const d = { brightness: 0, contrast: 0, saturation: 0, hue: 0, levels: null, curves: null };
  if (!a || typeof a !== 'object') return d;
  d.brightness = Math.min(100, Math.max(-100, num(a.brightness, 0)));
  d.contrast = Math.min(100, Math.max(-100, num(a.contrast, 0)));
  d.saturation = Math.min(100, Math.max(-100, num(a.saturation, 0)));
  d.hue = Math.min(180, Math.max(-180, num(a.hue, 0)));
  if (a.levels && typeof a.levels === 'object') {
    d.levels = {
      inBlack: Math.min(254, Math.max(0, num(a.levels.inBlack, 0))),
      inWhite: Math.min(255, Math.max(1, num(a.levels.inWhite, 255))),
      gamma: Math.min(4, Math.max(0.1, num(a.levels.gamma, 1))),
      outBlack: Math.min(255, Math.max(0, num(a.levels.outBlack, 0))),
      outWhite: Math.min(255, Math.max(1, num(a.levels.outWhite, 255)))
    };
    if (d.levels.inWhite <= d.levels.inBlack) d.levels.inWhite = Math.min(255, d.levels.inBlack + 1);
  }
  if (Array.isArray(a.curves) && a.curves.length >= 2) {
    d.curves = a.curves
      .map((p) => ({ x: Math.min(255, Math.max(0, num(p.x, 0))), y: Math.min(255, Math.max(0, num(p.y, 0))) }))
      .sort((p, q) => p.x - q.x)
      .slice(0, 12);
  }
  return d;
}

// Strip runtime-only fields (canvases, caches) so snapshots stay JSON and small.
// A smart layout description (req. 49): the arrangement, not coordinates. Sanitised on the way in and
// out so a hand-edited project file cannot push artwork off the artboard with a bad number.
export function sanitizeSmartLayout(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.sizes) || !v.sizes.length) return null;
  const mode = ['row', 'column', 'grid', 'stack'].includes(v.mode) ? v.mode : 'row';
  return {
    mode,
    gap: Math.max(0, Math.min(2000, Number(v.gap) || 0)),
    padding: Math.max(0, Math.min(2000, Number(v.padding) || 0)),
    columns: Math.max(0, Math.min(12, Number(v.columns) || 0)),
    align: ['start', 'center', 'end'].includes(v.align) ? v.align : 'center',
    rtl: v.rtl !== false,
    distribute: !!v.distribute,
    ids: (Array.isArray(v.ids) ? v.ids : []).slice(0, 500).map((x) => String(x)),
    sizes: v.sizes.slice(0, 500).filter((x) => x && x.id != null).map((x) => ({
      id: String(x.id), w: Math.max(1, Number(x.w) || 1), h: Math.max(1, Number(x.h) || 1)
    }))
  };
}

// Collections keep a small thumbnail and the numbers measured when the reference was added; anything
// else (a full-size photo, a foreign key) is dropped rather than carried into every snapshot.
export function sanitizeReferenceCollections(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 20).map((c, i) => ({
    id: String(c && c.id || `ref-${i + 1}`).slice(0, 40),
    name: String(c && c.name || '').slice(0, 60),
    items: (Array.isArray(c && c.items) ? c.items : []).slice(0, 60).filter((it) => it && typeof it.thumb === 'string' && it.thumb.startsWith('data:image/')).map((it, j) => ({
      id: String(it.id || `refitem-${i + 1}-${j + 1}`).slice(0, 48),
      name: String(it.name || '').slice(0, 80),
      thumb: it.thumb,
      analysis: it.analysis && typeof it.analysis === 'object' ? it.analysis : null,
      addedAt: Number(it.addedAt) || 0
    }))
  })).filter((c) => c.name);
}

export function modelDoc(doc) {
  const snap = {
    version: DOC_VERSION,
    id: doc.id,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    background: doc.background,
    backgroundColor: doc.backgroundColor,
    fxGrain: Math.max(0, Math.min(100, Number(doc.fxGrain) || 0)),
    gradient: doc.gradient || null,
    groups: sanitizeGroups(doc.groups),
    guides: (doc.guides || [])
      .filter((g) => g && (g.axis === 'x' || g.axis === 'y') && Number.isFinite(Number(g.pos)))
      .slice(0, 60)
      .map((g, i) => ({ id: String(g.id || `guide-${i + 1}`), axis: g.axis, pos: Math.round(Number(g.pos)) })),
    bleed: doc.bleed || { top: 0, right: 0, bottom: 0, left: 0 },
    // The page being edited keeps its layers in doc.layers; the index says which page that is,
    // so a snapshot taken while page 3 is open does not write page 3's artwork onto page 1.
    activePage: Array.isArray(doc.pages) && doc.pages.length
      ? Math.max(0, Math.min(doc.pages.length - 1, num(doc.activePage, 0)))
      : 0,
    pages: Array.isArray(doc.pages) && doc.pages.length
      ? doc.pages.map((pg, i) => ({
        id: String(pg.id || `page-${i + 1}`),
        name: String(pg.name || `صفحة ${i + 1}`).slice(0, 40),
        layers: i === Math.max(0, Math.min(doc.pages.length - 1, num(doc.activePage, 0))) ? doc.layers : (pg.layers || []),
        groups: i === Math.max(0, Math.min(doc.pages.length - 1, num(doc.activePage, 0))) ? sanitizeGroups(doc.groups) : sanitizeGroups(pg.groups)
      }))
      : null,
    reference: doc.reference || null,
    // Reference collections (req. 248) belong to the project: they survive save, reload and undo like
    // any other part of the document, so they are in the model and not only in the browser.
    referenceCollections: sanitizeReferenceCollections(doc.referenceCollections),
    activeLayerId: doc.activeLayerId,
    // A smart layout is part of the document, not a transient UI state: it has to survive undo,
    // redo, save and reload, or a resize after reopening would forget the arrangement (req. 49).
    smartLayout: sanitizeSmartLayout(doc.smartLayout),
    // The resize base has to travel with the document: undo/redo snapshots go through this model, and a
    // saved-then-reopened project must still know what "the original size" was (review, 29 Dec).
    resizeBase: doc.resizeBase && Number(doc.resizeBase.width) > 0 && Number(doc.resizeBase.height) > 0
      ? { width: Math.round(Number(doc.resizeBase.width)), height: Math.round(Number(doc.resizeBase.height)) }
      : null,
    smartObjects: doc.smartObjects || {},
    // timeline frames travel with the project (each frame keeps its own snapshot)
    frames: Array.isArray(doc.frames) ? doc.frames.map((f) => ({ id: f.id, name: f.name, snap: f.snap, duration: f.duration })) : [],
    // An optional soundtrack for the timeline: the file itself travels with the
    // project so a reopened design still exports with its audio.
    // Several soundtrack tracks (music + voice). `audio` stays as a mirror of the
    // first track so older code and saved projects keep working.
    audioTracks: (Array.isArray(doc.audioTracks) ? doc.audioTracks : (doc.audio && doc.audio.src ? [doc.audio] : []))
      .filter((t) => t && typeof t.src === 'string' && t.src.startsWith('data:audio/'))
      .slice(0, 4)
      .map((t, i) => ({
        id: String(t.id || `track-${i + 1}`).slice(0, 40),
        src: t.src,
        name: String(t.name || 'audio').slice(0, 80),
        type: String(t.type || 'audio/mpeg'),
        volume: Math.max(0, Math.min(1, Number(t.volume ?? 1))),
        duration: Math.max(0, Number(t.duration) || 0),
        trimStart: Math.max(0, Number(t.trimStart) || 0),
        trimEnd: t.trimEnd == null ? null : Math.max(0, Number(t.trimEnd) || 0),
        fadeIn: Math.max(0, Number(t.fadeIn) || 0),
        fadeOut: Math.max(0, Number(t.fadeOut) || 0),
        offsetMs: Math.max(0, Math.min(10000, Number(t.offsetMs) || 0))
      })),
    audio: doc.audio && doc.audio.src ? {
      src: doc.audio.src,
      name: String(doc.audio.name || 'audio').slice(0, 80),
      type: String(doc.audio.type || 'audio/mpeg'),
      volume: Math.max(0, Math.min(1, Number(doc.audio.volume ?? 1))),
      trimStart: Math.max(0, Number(doc.audio.trimStart) || 0),
      trimEnd: doc.audio.trimEnd == null ? null : Math.max(0, Number(doc.audio.trimEnd) || 0),
      fadeIn: Math.max(0, Number(doc.audio.fadeIn) || 0),
      fadeOut: Math.max(0, Number(doc.audio.fadeOut) || 0),
      offsetMs: Math.max(0, Math.min(10000, Number(doc.audio.offsetMs) || 0)),
      duration: Math.max(0, Number(doc.audio.duration) || 0)
    } : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    layers: doc.layers.map((l) => {
      const { canvas, rev, _adjKey, _adjCanvas, _textKey, _textCanvas, _shapeKey, _shapeCanvas,
        _filterKey, _filteredCanvas, _maskKey, _maskCanvas, _pathKey, _pathCanvas, ...rest } = l;
      return rest;
    })
  };
  // Deep copy: snapshots must never share arrays with the live document.
  return cloneDoc(snap);
}
