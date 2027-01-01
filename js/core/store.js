// Store — the single source of truth the UI and canvas talk to.
// Mutations go through here so history, autosave and repaint stay in sync (req. 202/203).
import { History } from './history.js';
import { interpolateFrames, keysFor } from '../engines/animation-engine.js';
import { upsertKey, removeKeyAt, layerAnimated, sortKeys } from '../engines/keyframe-engine.js';
import {
  createDocument, validateDocument, modelDoc, touch, duplicateDocument, makeId
} from '../engines/document-engine.js';
import {
  createRasterLayer, createTextLayer, createShapeLayer, createPathLayer, createScene3dLayer, addLayer, removeLayer, findLayer,
  activeLayer, duplicateLayer, moveLayer, moveLayerById, uniqueName, alignLayers, distributeLayers, spaceEvenly,
  createGroup, findGroup, groupLayers, uniqueGroupName, exportLayers, importLayers
} from '../engines/layer-engine.js';
import { SelectionEngine } from '../engines/selection-engine.js';
import { storage, createAutosave, versions } from '../engines/storage-engine.js';
import { exportImage, downloadBlob, thumbnail, exportPsd, exportSvg, exportPdf, exportVectorPdf, exportProject, parseProjectFile, flatten } from '../engines/export-engine.js';
import { segmentImage, elementToDataUrl, backgroundToDataUrl } from '../engines/layer-extraction.js';
import { makeEditSession, stageSuggestion, clearSession, applySession, isStaged, stagedRows, setEntryIncluded, includedCount } from '../engines/edit-engine.js';
import { replayOps } from '../engines/paint-engine.js';
import { defaultFilters } from '../engines/filter-engine.js';
import { ensureMask, defaultMask, hasMask } from '../engines/mask-engine.js';
import { buildRemovalMask } from '../engines/bg-remove-engine.js';
import { layerBitmap, drawLayer, layerBounds } from '../engines/render-engine.js';
import { idb } from './idb.js';
import { playLayer as playVideoLayer, pauseLayer as pauseVideoLayer, isPlaying as isVideoPlaying, setLayerFlags, stillFromAsset, saveVideoAsset, removeVideoAsset, forgetElement as forgetVideoElement } from '../engines/video-layer-engine.js';
import { makeCanvas } from '../engines/canvas-factory.js';
import { makeNode } from '../engines/path-engine.js';
import { fitTextSize } from '../engines/text-engine.js';
import { transformDocument, resizeDocument, cropDocument, expandDocument } from '../engines/transform-doc-engine.js';
import { reflow } from '../engines/smart-layout.js';
import { findLook } from '../engines/looks.js';
import { defaultEffects } from '../engines/effects-engine.js';
import { presetNodes } from '../engines/shapes-library.js';
import { booleanLayer } from '../engines/path-boolean.js';
import { buildFromTemplate } from '../engines/templates.js';
import { defaultQuad, warpPerspective } from '../engines/perspective-engine.js';
import { convertToSmart, replaceSmartSource, resetSmartTransform, detachSmart, ensureRegistry } from '../engines/smart-object-engine.js';
import { EMPTY_ADJUST } from '../engines/layer-engine.js';
import { t } from './i18n.js';

// Searching a name in Arabic has to survive the way Arabic is actually typed: the same word arrives with
// or without a hamza, with a teh marbuta or a heh, with diacritics, or stretched with a tatweel. Lower
// casing does nothing for Arabic, so the letters themselves are folded to one form before comparing.
const AR_FOLD = { '\u0623': '\u0627', '\u0625': '\u0627', '\u0622': '\u0627', '\u0671': '\u0627', '\u0649': '\u064A', '\u0626': '\u064A', '\u0629': '\u0647', '\u0624': '\u0648' };
export function normaliseSearch(value) {
  return String(value || '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // diacritics and Quranic marks
    .replace(/\u0640/g, '')                                 // tatweel
    .replace(/[\u0623\u0625\u0622\u0671\u0649\u0626\u0629\u0624]/g, (c) => AR_FOLD[c] || c)
    .toLowerCase();
}

export class Store {
  constructor(bus) {
    this.bus = bus;
    this.doc = null;
    this.history = new History(60);
    this.selection = new SelectionEngine();
    this.tool = 'brush';
    this.toolSettings = {
      brush: { size: 28, hardness: 0.8, opacity: 1, color: '#e8b464', head: 'round' },
      eraser: { size: 40, hardness: 0.85, opacity: 1 },
      shape: { shape: 'rect', fill: '#e8b464', stroke: '#ffffff', strokeWidth: 0, radius: 24 },
      pen: { fill: '#e8b464', stroke: '#ffffff', strokeWidth: 0 },
      wand: { tolerance: 42, feather: 2 },
      text: { font: 'Cairo', size: 72, color: '#ffffff', align: 'center', direction: 'rtl' },
      clone: { mode: 'clone', size: 90, hardness: 0.6, opacity: 1, srcX: null, srcY: null }
    };
    this.clonePickSource = false;
    this.resizeScaleContent = true;
    this.grid = { on: false, size: 60, snap: false };
    // Smart guides: align a dragged layer to other layers and the canvas. On by default, off when
    // the user turns on grid snapping (one snapping rule at a time).
    this.guides = true;
    // Rulers along the stage edges; dragging out of one drops a guide.
    this.rulers = true;
    // Platform safe zones drawn on the overlay (never exported).
    this.safeZone = null;
    this.layersFilter = { query: '', kind: 'all' };
    this.multiSelectMode = false;
    this.selectedLayerIds = [];
    this.view = { zoom: 1, panX: 0, panY: 0, fit: true };
    this.maskEditing = false;
    this.selectCombine = 'new';
    this.persp = null;
    this.saveState = 'saved';
    this.lastLabel = '';
    this.lastCommitAt = 0;
    this.autosave = createAutosave((status, err) => {
      this.saveState = status;
      this.saveError = err || null;
      this.bus.emit('save:status', status);
    });
  }

  // ---------- document lifecycle ----------
  setDocument(doc, { resetHistory = true } = {}) {
    this.doc = doc;
    for (const layer of doc.layers) {
      if (layer.type === 'raster') replayOps(layer);
    }
    if (resetHistory) this.history.reset(doc);
    this.selection.clear();
    this.bus.emit('doc:loaded', doc);
    this.bus.emit('doc:changed', doc);
  }

  newDocument(opts) {
    const doc = createDocument(opts);
    const base = createRasterLayer(doc, { name: 'Background' });
    if (doc.background === 'color') {
      base.ops.push({ type: 'clear' });
    }
    addLayer(doc, base);
    doc.activeLayerId = base.id;
    this.setDocument(doc);
    this.autosave.schedule(doc);
    return doc;
  }

  // Document background: colour, gradient or transparent — all through the real history.
  setBackgroundGradient(gradient) {
    if (!this.doc) return null;
    if (gradient) {
      if (this.doc.background !== 'gradient') this.doc._bgBeforeGradient = this.doc.background;
      this.doc.background = 'gradient';
      this.doc.gradient = { type: gradient.type === 'radial' ? 'radial' : 'linear', angle: Number(gradient.angle) || 0, from: gradient.from, to: gradient.to };
    } else {
      if (this.doc.background === 'gradient') this.doc.background = this.doc._bgBeforeGradient || 'transparent';
      delete this.doc._bgBeforeGradient;
      this.doc.gradient = null;
    }
    this.commit('doc-background-gradient', { coalesce: false });
    return this.doc;
  }

  commit(label = 'edit', { coalesce = false } = {}) {
    if (!this.doc) return;
    // Step log (req. 29): every commit is recorded with its label and time.
    if (!this.stepLog) this.stepLog = [];
    const last = this.stepLog[this.stepLog.length - 1];
    if (coalesce && last && last.label === label && Date.now() - last.at < 900) {
      last.at = Date.now();
      last.count = (last.count || 1) + 1;
    } else {
      this.stepLog.push({ label, at: Date.now(), count: 1 });
      if (this.stepLog.length > 200) this.stepLog.shift();
    }
    touch(this.doc);
    const now = Date.now();
    if (coalesce && this.lastLabel === label && now - this.lastCommitAt < 900) {
      this.history.replaceTop(this.doc);
    } else {
      this.history.push(this.doc, label);
    }
    this.lastLabel = label;
    this.lastCommitAt = now;
    this.autosave.schedule(this.doc);
    this.bus.emit('doc:changed', this.doc);
    this.bus.emit('history:changed', this.historyState());
  }

  historyList() {
    return this.history.list();
  }

  jumpToHistory(index) {
    const snapshot = this.history.jumpTo(index);
    if (!snapshot) return false;
    this.restore(snapshot);
    this.bus.emit('doc:changed', this.doc);
    this.bus.emit('history:changed', this.historyState());
    return true;
  }

  historyState() {
    return { canUndo: this.history.canUndo(), canRedo: this.history.canRedo(), depth: this.history.depth };
  }

  restore(snapshot) {
    if (!snapshot) return false;
    const activeId = snapshot.activeLayerId;
    this.doc = snapshot;
    for (const layer of this.doc.layers) {
      if (layer.type === 'raster') replayOps(layer);
    }
    this.doc.activeLayerId = activeId;
    this.selection.clear();
    this.autosave.schedule(this.doc);
    this.bus.emit('doc:loaded', this.doc);
    this.bus.emit('doc:changed', this.doc);
    this.bus.emit('history:changed', this.historyState());
    return true;
  }

  undo() {
    const snap = this.history.undo();
    if (!snap) return false;
    this.restore(snap);
    return true;
  }

  redo() {
    const snap = this.history.redo();
    if (!snap) return false;
    this.restore(snap);
    return true;
  }

  // ---------- layers ----------
  get active() { return activeLayer(this.doc); }

  setTool(tool) {
    this.tool = tool;
    this.clonePickSource = false;
    this.bus.emit('tool:changed', tool);
  }

  // Clone stamp: the next tap on the canvas marks the source point.
  pickCloneSource() {
    this.clonePickSource = true;
    this.bus.emit('tool:changed', this.tool);
    return true;
  }

  setCloneSource(x, y) {
    this.toolSettings.clone.srcX = Math.round(x);
    this.toolSettings.clone.srcY = Math.round(y);
    this.clonePickSource = false;
    this.bus.emit('tool:changed', this.tool);
    return true;
  }

  setCloneMode(mode) {
    this.toolSettings.clone.mode = mode === 'heal' ? 'heal' : 'clone';
    this.bus.emit('tool:changed', this.tool);
    return this.toolSettings.clone.mode;
  }

  // ---------- multi-layer selection ----------
  // ---------- project file ----------
  saveProjectFile() {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    exportProject(this.doc);
    return { ok: true };
  }

  async importProjectFile(text) {
    let doc;
    try {
      doc = parseProjectFile(text);
    } catch (err) {
      return { ok: false, reason: err.message || 'badFile' };
    }
    doc.id = makeId('doc');
    this.setDocument(doc);
    await this.saveProject();
    this.bus.emit('doc:loaded', this.doc);
    // Opening a file that came from an older build says so (req. 142/271) — the same message the
    // project list shows when an old project is opened.
    if (doc.migration) this.bus.emit('toast', doc.migration.tooNew ? 'fileFromNewer' : 'fileUpgraded');
    return { ok: true, name: doc.name, layers: doc.layers.length, migrated: doc.migration || null };
  }

  // ---------- looks (one-tap colour grades) ----------
  applyLook(id) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    const look = findLook(id);
    if (!look) return { ok: false, reason: 'unknownLook' };
    layer.adjust = { ...EMPTY_ADJUST, ...(layer.adjust || {}), ...look.adjust };
    layer.filters = { ...defaultFilters(), ...(layer.filters || {}), ...look.filters };
    this.commit('look', { coalesce: false });
    return { ok: true, id };
  }

  clearLook() {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    layer.adjust = { ...EMPTY_ADJUST };
    layer.filters = defaultFilters();
    this.commit('look-reset', { coalesce: false });
    return { ok: true };
  }

  // ---------- layer list filter ----------
  setLayersFilter(patch = {}) {
    this.layersFilter = { ...this.layersFilter, ...patch };
    this.bus.emit('layers:filter', this.layersFilter);
    return this.layersFilter;
  }

  layerMatchesFilter(layer, filter = this.layersFilter) {
    if (!layer) return false;
    if (filter.kind === 'hidden' && layer.visible !== false) return false;
    if (filter.kind === 'locked' && layer.locked !== true) return false;
    if (filter.kind === 'text' && layer.type !== 'text') return false;
    if (filter.kind === 'shape' && layer.type !== 'shape' && layer.type !== 'path') return false;
    if (filter.kind === 'image' && !(layer.type === 'raster' && (layer.ops || []).some((o) => o.type === 'image'))) return false;
    if (filter.kind === 'smart' && !layer.smartId) return false;
    const q = normaliseSearch(String(filter.query || '').trim());
    if (q && !normaliseSearch(layer.name).includes(q)) return false;
    return true;
  }

  layerFilterCounts() {
    const base = { all: 0, hidden: 0, locked: 0, text: 0, shape: 0, image: 0, smart: 0 };
    for (const layer of this.doc?.layers || []) {
      base.all += 1;
      if (layer.visible === false) base.hidden += 1;
      if (layer.locked === true) base.locked += 1;
      if (layer.type === 'text') base.text += 1;
      if (layer.type === 'shape' || layer.type === 'path') base.shape += 1;
      if (layer.type === 'raster' && (layer.ops || []).some((o) => o.type === 'image')) base.image += 1;
      if (layer.smartId) base.smart += 1;
    }
    return base;
  }

  // ---------- grid ----------
  setSafeZone(zone) {
    this.safeZone = zone || null;
    this.bus.emit('safe-zone:changed', this.safeZone);
    return this.safeZone;
  }

  setRulers(on) {
    this.rulers = on !== false;
    this.bus.emit('rulers:changed', this.rulers);
    return this.rulers;
  }

  setGrid(patch = {}) {
    this.grid = { ...this.grid, ...patch };
    if (this.grid.size) this.grid.size = Math.max(8, Math.min(400, Math.round(this.grid.size)));
    this.bus.emit('grid:changed', this.grid);
    return this.grid;
  }

  snapValue(v) {
    if (!this.grid.snap || !this.grid.size) return Math.round(v);
    return Math.round(v / this.grid.size) * this.grid.size;
  }

  setMultiSelectMode(on) {
    this.multiSelectMode = on === true;
    if (!this.multiSelectMode) this.selectedLayerIds = [];
    else if (this.doc?.activeLayerId && !this.selectedLayerIds.length) this.selectedLayerIds = [this.doc.activeLayerId];
    this.bus.emit('doc:changed', this.doc);
    return this.multiSelectMode;
  }

  toggleLayerSelection(id) {
    if (!this.doc || !findLayer(this.doc, id)) return false;
    const at = this.selectedLayerIds.indexOf(id);
    if (at >= 0) this.selectedLayerIds.splice(at, 1);
    else this.selectedLayerIds.push(id);
    this.doc.activeLayerId = id;
    this.bus.emit('doc:changed', this.doc);
    return this.selectedLayerIds.includes(id);
  }

  isLayerSelected(id) {
    return this.selectedLayerIds.includes(id);
  }

  selectAllLayers() {
    if (!this.doc) return 0;
    this.multiSelectMode = true;
    this.selectedLayerIds = this.doc.layers.filter((l) => !l.locked).map((l) => l.id);
    this.bus.emit('doc:changed', this.doc);
    return this.selectedLayerIds.length;
  }

  clearLayerSelection() {
    this.selectedLayerIds = [];
    this.bus.emit('doc:changed', this.doc);
    return true;
  }

  // every action that can move artwork acts on the whole selection
  selectionIds() {
    const ids = this.selectedLayerIds.filter((id) => findLayer(this.doc, id));
    if (ids.length) return ids;
    return this.doc?.activeLayerId ? [this.doc.activeLayerId] : [];
  }

  // Clip the selected layer to another layer's shape (any type), or clear it.
  setLayerClip(clipId = null) {
    const id = this.doc?.activeLayerId;
    const layer = id ? findLayer(this.doc, id) : null;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (clipId) {
      const clipLayer = findLayer(this.doc, clipId);
      if (!clipLayer) return { ok: false, reason: 'noClipLayer' };
      if (clipLayer.id === layer.id) return { ok: false, reason: 'sameLayer' };
      layer.clipTo = clipLayer.id;
      this.commit('clip-layer', { coalesce: false });
      return { ok: true, clipTo: clipLayer.id };
    }
    delete layer.clipTo;
    this.commit('clear-clip', { coalesce: false });
    return { ok: true, clipTo: null };
  }

  // Clip to the layer directly below this one — the everyday "clip to the shape under me".
  clipToLayerBelow() {
    const id = this.doc?.activeLayerId;
    if (!id) return { ok: false, reason: 'noLayer' };
    const index = this.doc.layers.findIndex((l) => l.id === id);
    if (index <= 0) return { ok: false, reason: 'noLayerBelow' };
    return this.setLayerClip(this.doc.layers[index - 1].id);
  }

  // Path boolean: two selected shapes/paths in, one real path layer out (union/subtract/intersect).
  booleanPaths(op = 'union') {
    const ids = this.selectionIds();
    if (ids.length < 2) return { ok: false, reason: 'needTwoLayers' };
    const layers = ids.map((id) => findLayer(this.doc, id)).filter(Boolean);
    if (layers.length < 2) return { ok: false, reason: 'needTwoLayers' };
    // Bottom layer first: subtracting removes the top shape from the one below it.
    const ordered = layers.slice().sort((a, b) => (this.doc.layers.indexOf(a) - this.doc.layers.indexOf(b)));
    const [base, ...rest] = ordered;
    let current = base;
    let made = 0;
    for (const other of rest) {
      const next = booleanLayer(current, other, op, { name: base.name });
      if (!next) continue;
      made += 1;
      current = next;
    }
    if (!made) return { ok: false, reason: 'emptyResult' };
    // The result replaces everything it was built from, in one undo step.
    const index = this.doc.layers.indexOf(base);
    this.doc.layers = this.doc.layers.filter((l) => !ordered.includes(l));
    current.id = makeId("layer");
    this.doc.layers.splice(Math.max(0, Math.min(index, this.doc.layers.length)), 0, current);
    this.doc.activeLayerId = current.id;
    this.selectedLayerIds = [current.id];
    this.commit('boolean-paths', { coalesce: false });
    return { ok: true, layerId: current.id, op, contours: 1 + (current.subPaths || []).length };
  }

  alignSelected(mode) {
    const ids = this.selectionIds();
    if (!ids.length) return { ok: false, reason: 'noLayer' };
    // One layer aligns to the page; several align inside their own box.
    const target = ids.length > 1 ? 'selection' : 'canvas';
    const n = alignLayers(this.doc, ids, mode, target);
    if (!n) return { ok: false, reason: 'noLayer' };
    this.commit('align-layers', { coalesce: false });
    return { ok: true, count: n, target };
  }

  spaceEvenlySelected(axis) {
    const ids = this.selectionIds();
    if (ids.length < 3) return { ok: false, reason: 'needThreeLayers' };
    const res = spaceEvenly(this.doc, ids, axis);
    if (!res.ok) return res;
    this.commit('space-evenly', { coalesce: false });
    return res;
  }

  distributeSelected(axis) {
    const ids = this.selectionIds();
    if (ids.length < 3) return { ok: false, reason: 'needThreeLayers' };
    distributeLayers(this.doc, ids, axis);
    this.commit('distribute-layers', { coalesce: false });
    return { ok: true, count: ids.length };
  }

  moveSelectedBy(dx, dy, { coalesce = true } = {}) {
    const ids = this.selectionIds();
    if (!ids.length) return false;
    for (const id of ids) {
      const layer = findLayer(this.doc, id);
      if (!layer || layer.locked) continue;
      layer.x = Math.round(layer.x + dx);
      layer.y = Math.round(layer.y + dy);
    }
    this.commit('move-layers', { coalesce });
    return true;
  }

  setActiveLayer(id) {
    if (!this.doc || !findLayer(this.doc, id)) return;
    this.doc.activeLayerId = id;
    this.bus.emit('layer:selected', id);
    this.bus.emit('doc:changed', this.doc);
  }

  addLayer(type, opts = {}) {
    // `commit:false` lets a caller create the layer and commit once, together with what it does to it —
    // otherwise a stroke on a shape layer left an empty picture layer behind after undo.
    const shouldCommit = opts.commit !== false;
    if (!this.doc) return null;
    let layer;
    if (type === 'path') layer = createPathLayer(this.doc, { name: t('pen'), ...opts });
    else if (type === 'text') layer = createTextLayer(this.doc, { name: t('text'), ...this.toolSettings.text, ...opts });
    else if (type === 'shape') layer = createShapeLayer(this.doc, { name: t('shape'), ...this.toolSettings.shape, ...opts });
    else layer = createRasterLayer(this.doc, { name: t('raster'), ...opts });
    layer.name = uniqueName(this.doc, layer.name);
    addLayer(this.doc, layer);
    if (shouldCommit) this.commit('add-layer');
    this.bus.emit('layer:selected', layer.id);
    return layer;
  }

  // ---------- video layers ----------
  // The clip itself lives in IndexedDB; the layer keeps the id, the trim and the playback flags.
  // Deleting a video layer must not leave its megabytes behind: drop the clip from IndexedDB once
  // no layer in the document points at it any more.
  async releaseVideoAsset(layer) {
    if (!layer || layer.type !== 'video' || !layer.assetId) return { ok: false, reason: 'notVideo' };
    const stillUsed = (this.doc?.layers || []).some((l) => l.assetId === layer.assetId);
    if (stillUsed) return { ok: false, reason: 'inUse' };
    forgetVideoElement(layer.id);
    const removed = await removeVideoAsset(layer.assetId);
    return { ok: removed, assetId: layer.assetId };
  }

  // Clips nobody points at (a crashed import, a project that was replaced) get cleared out, so the
  // store does not grow without limit.
  async sweepOrphanVideoAssets() {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const used = new Set((this.doc.layers || []).filter((l) => l.type === 'video').map((l) => l.assetId));
    let removed = 0;
    try {
      const all = await idb.video.all();
      for (const record of all || []) {
        if (!used.has(record.id)) {
          await removeVideoAsset(record.id);
          removed += 1;
        }
      }
    } catch {
      return { ok: false, reason: 'idbRead' };
    }
    return { ok: true, removed };
  }

  addVideoLayer(meta = {}) {
    if (!this.doc) return null;
    const w = Math.max(1, Math.round(meta.w || 640));
    const h = Math.max(1, Math.round(meta.h || 360));
    const layer = createRasterLayer(this.doc, { name: meta.name || 'فيديو', w, h });
    layer.type = 'video';
    layer.ops = [];
    layer.assetId = meta.assetId || null;
    layer.poster = meta.poster || null;
    layer.duration = Math.max(0, Number(meta.duration) || 0);
    layer.trimStart = 0;
    layer.trimEnd = layer.duration;
    layer.loop = true;
    layer.muted = true;
    // Centre it like an imported picture, so the clip does not land in the corner.
    layer.x = Math.round((this.doc.width - w) / 2);
    layer.y = Math.round((this.doc.height - h) / 2);
    layer.name = uniqueName(this.doc, layer.name);
    addLayer(this.doc, layer);
    this.commit('add-video');
    this.bus.emit('layer:selected', layer.id);
    this.bus.emit('doc:changed', this.doc);
    return layer;
  }

  setVideoTrim(id, { trimStart, trimEnd }) {
    const layer = findLayer(this.doc, id);
    if (!layer || layer.type !== 'video') return { ok: false, reason: 'notVideo' };
    if (trimStart != null) layer.trimStart = Math.max(0, Number(trimStart) || 0);
    if (trimEnd != null) layer.trimEnd = Math.max(layer.trimStart + 0.1, Number(trimEnd) || 0);
    this.commit('video-trim', { coalesce: true });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, trimStart: layer.trimStart, trimEnd: layer.trimEnd };
  }

  setVideoFlags(id, flags = {}) {
    const layer = findLayer(this.doc, id);
    if (!layer || layer.type !== 'video') return { ok: false, reason: 'notVideo' };
    setLayerFlags(layer, flags);
    this.commit('video-flags', { coalesce: true });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, loop: layer.loop, muted: layer.muted, speed: layer.speed ?? 1 };
  }

  async toggleVideoPlayback(id = null) {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer || layer.type !== 'video') return { ok: false, reason: 'notVideo' };
    if (isVideoPlaying(layer.id)) {
      pauseVideoLayer(layer.id);
      this.bus.emit('video:playing', { id: layer.id, playing: false });
      this.bus.emit('doc:changed', this.doc);
      return { ok: true, playing: false };
    }
    const res = await playVideoLayer(layer, () => this.bus.emit('doc:changed', this.doc), () => {
      this.bus.emit('video:playing', { id: layer.id, playing: false });
      this.bus.emit('doc:changed', this.doc);
    });
    if (res.ok) this.bus.emit('video:playing', { id: layer.id, playing: true });
    return res;
  }

  async videoLayerStill(id, seconds = null) {
    const layer = findLayer(this.doc, id);
    if (!layer || layer.type !== 'video' || !layer.assetId) return { ok: false, reason: 'notVideo' };
    const at = seconds == null ? (layer.trimStart || 0) : seconds;
    const still = await stillFromAsset(layer.assetId, at, { width: layer.w, height: layer.h });
    if (!still.ok) return still;
    layer.poster = still.dataUrl;
    this.commit('video-poster', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return still;
  }

  // An adjustment layer: a layer that holds only correction values and changes everything under it.
  // The layers below keep their own pixels, so hiding or deleting this layer brings the design back.
  // Turn the current selection into a layer mask on any layer: white keeps, transparent hides, and the
  // layer's own pixels are never touched. Returns a reason instead of failing silently.
  maskFromSelection(layerId = null) {
    const layer = findLayer(this.doc, layerId || this.doc?.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    const sel = this.selection;
    if (!sel || !sel.path) return { ok: false, reason: 'noSelection' };
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(layer.w));
    c.height = Math.max(1, Math.round(layer.h));
    const ctx = c.getContext('2d');
    // Masks are alpha-based and start white, so the part to hide is what gets painted out — and the
    // selection lives in document space, which is where the layer's box starts only when it is at 0,0.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.save();
    ctx.translate(-(Number(layer.x) || 0), -(Number(layer.y) || 0));
    try { ctx.fill(sel.path); } catch { /* nothing selected: the mask stays fully visible */ }
    ctx.restore();
    ensureMask(layer);
    layer.mask.ops.push({ type: 'image', mode: 'hide', src: c.toDataURL('image/png') });
    layer.mask.enabled = true;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('mask-from-selection');
    return { ok: true, layerId: layer.id, name: layer.name };
  }

  addAdjustmentLayer(adjust = {}, name = 'طبقة تعديل', { fromSelection = false } = {}) {
    if (!this.doc) return null;
    const layer = createRasterLayer(this.doc, { name, w: this.doc.width, h: this.doc.height });
    layer.type = 'adjust';
    layer.ops = [];
    layer.adjust = { ...(adjust || {}) };
    layer.x = 0; layer.y = 0;
    // Limiting the correction to the current selection: the selection becomes the layer's mask, black
    // outside and white inside, so the layers under the rest of the design stay exactly as they are.
    const sel = this.selection;
    if (fromSelection && sel && sel.path) {
      const c = document.createElement('canvas');
      c.width = this.doc.width; c.height = this.doc.height;
      const ctx = c.getContext('2d');
      // Masks here are alpha-based and start white (everything visible), so what has to be painted is the
      // part to HIDE: opaque everywhere except the selection, applied with mode 'hide'. Painting the
      // selection white instead would change nothing — white on white.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'destination-out';
      try { ctx.fill(sel.path); } catch { /* an empty path hides everything: nothing corrected */ }
      ensureMask(layer);
      layer.mask.ops.push({ type: 'image', mode: 'hide', src: c.toDataURL('image/png') });
      layer.mask.enabled = true;
      layer.mask.rev = (layer.mask.rev || 0) + 1;
    }
    layer.name = uniqueName(this.doc, name);
    addLayer(this.doc, layer);
    this.commit('add-adjustment-layer', { coalesce: false });
    return layer;
  }

  addImageLayer(src, naturalW, naturalH, name = 'Image', meta = {}) {
    if (!this.doc) return null;
    const maxW = this.doc.width, maxH = this.doc.height;
    const ratio = Math.min(maxW / naturalW, maxH / naturalH, 1);
    const w = Math.max(1, Math.round(naturalW * ratio));
    const h = Math.max(1, Math.round(naturalH * ratio));
    const layer = createRasterLayer(this.doc, { name, w, h });
    layer.ops.push({ type: 'image', src, x: 0, y: 0, w, h });
    layer.x = Math.round((this.doc.width - w) / 2);
    layer.y = Math.round((this.doc.height - h) / 2);
    layer.name = uniqueName(this.doc, name);
    // The colour profile the file came with (req. 110): stored as numbers so it survives a reload.
    if (meta && meta.icc) layer.icc = meta.icc;
    addLayer(this.doc, layer);
    replayOps(layer);
    // If the bitmap was not decoded yet, repaint as soon as it is.
    const probe = new Image();
    probe.onload = () => {
      if (this.doc.layers.includes(layer)) {
        replayOps(layer);
        this.bus.emit('doc:changed', this.doc);
      }
    };
    probe.src = src;
    this.commit('add-image');
    this.bus.emit('layer:selected', layer.id);
    return layer;
  }

  // A live 3D object: it renders itself at whatever time the canvas or the exporter asks for.
  addScene3dLayer(scene, name = 'مجسم 3D') {
    if (!this.doc) return null;
    const layer = createScene3dLayer(this.doc, { name, scene });
    layer.name = uniqueName(this.doc, name);
    addLayer(this.doc, layer);
    this.commit('add-scene3d');
    this.bus.emit('layer:selected', layer.id);
    return layer;
  }

  // ---------- keyframes on any layer ----------
  // Where a frame starts on the timeline, in milliseconds.
  frameStartMs(index = null) {
    const frames = this.frames();
    const stop = index == null ? frames.length : Math.max(0, Math.min(index, frames.length));
    let sum = 0;
    for (let i = 0; i < stop; i++) sum += Math.max(20, Number(frames[i].duration) || 200);
    return sum;
  }

  addLayerKey(id = null, timeMs = null, ease = 'linear', bezier = null) {
    const layer = findLayer(this.doc, id || this.doc?.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.locked) return { ok: false, reason: 'locked' };
    const t = timeMs == null ? (this.keyTimeMs ?? this.frameStartMs(this.activeFrame ?? 0)) : timeMs;
    layer.keys = upsertKey(layer.keys, t, layer, ease, bezier);
    this.commit('layer-key', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, time: Math.round(t), count: layer.keys.length, name: layer.name };
  }

  removeLayerKey(id = null, timeMs = null) {
    const layer = findLayer(this.doc, id || this.doc?.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    const t = timeMs == null ? (this.keyTimeMs ?? this.frameStartMs(this.activeFrame ?? 0)) : timeMs;
    const before = (layer.keys || []).length;
    layer.keys = removeKeyAt(layer.keys, t);
    if (layer.keys.length === before) return { ok: false, reason: 'noKeyHere' };
    this.commit('layer-key-remove', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, time: Math.round(t), count: layer.keys.length };
  }

  // The playhead the timeline shows: tapping a key dot moves it here, and a new key lands on it.
  setKeyTime(ms) {
    this.keyTimeMs = Math.max(0, Math.round(Number(ms) || 0));
    this.bus.emit('key:time', this.keyTimeMs);
    return this.keyTimeMs;
  }

  timelineMs() {
    return this.frameStartMs(this.frames().length);
  }

  clearLayerKeys(id = null) {
    const layer = findLayer(this.doc, id || this.doc?.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    layer.keys = [];
    this.commit('layer-keys-clear', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true };
  }

  layerKeyInfo(id = null) {
    const layer = findLayer(this.doc, id || this.doc?.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    const keys = sortKeys(layer.keys || []);
    return {
      ok: true,
      name: layer.name,
      count: keys.length,
      animated: layerAnimated(layer),
      keys: keys.map((k) => Math.round(k.t)),
      eases: keys.map((k) => k.ease || 'linear'),
      beziers: keys.map((k) => k.bezier || null)
    };
  }

  // Re-render the 3D layers on the canvas while the timeline plays.
  setScenePlaying(on) {
    this.scenePlaying = !!on;
    this.bus.emit('scene:playing', this.scenePlaying);
    return this.scenePlaying;
  }

  deleteLayer(id = null) {
    const target = id || this.doc?.activeLayerId;
    if (!target) return false;
    // A locked layer is not deleted either — the lock covers every edit, and deleting
    // it is the biggest edit there is.
    const locked = findLayer(this.doc, target);
    if (locked && locked.locked) { this.bus.emit('toast', 'lockedLayer'); return false; }
    const removed = removeLayer(this.doc, target);
    if (!removed) return false;
    // The clip is NOT deleted here: undo has to be able to bring the layer back with its video.
    // `sweepOrphanVideoAssets` clears clips nothing points at, on project open.
    this.commit('delete-layer');
    this.bus.emit('layer:selected', this.doc.activeLayerId);
    return true;
  }

  duplicateActiveLayer() {
    if (!this.doc?.activeLayerId) return null;
    const copy = duplicateLayer(this.doc, this.doc.activeLayerId);
    if (copy) {
      if (copy.type === 'raster') replayOps(copy);
      this.commit('duplicate-layer');
      this.bus.emit('layer:selected', copy.id);
    }
    return copy;
  }

  duplicateLayerById(id) {
    const copy = duplicateLayer(this.doc, id);
    if (!copy) return null;
    if (copy.type === 'raster') replayOps(copy);
    this.commit('duplicate-layer');
    this.bus.emit('layer:selected', copy.id);
    return copy;
  }

  reorderLayer(fromIndex, toIndex) {
    if (moveLayer(this.doc, fromIndex, toIndex)) {
      this.commit('reorder-layer');
      return true;
    }
    return false;
  }

  // Rebuild the whole order from the panel (ids listed top-first).
  setLayerOrder(idsTopFirst) {
    const byId = new Map(this.doc.layers.map((l) => [l.id, l]));
    const next = [...idsTopFirst].reverse().map((id) => byId.get(id)).filter(Boolean);
    if (next.length !== this.doc.layers.length) return false;
    const same = next.every((l, i) => l.id === this.doc.layers[i].id);
    if (same) return false;
    this.doc.layers = next;
    this.commit('reorder-layer');
    return true;
  }

  // Flip a layer in place: the artwork mirrors around its own centre.
  flipLayer(id = null, axis = 'h') {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (axis === 'v') layer.scaleY = -(layer.scaleY || 1);
    else layer.scaleX = -(layer.scaleX || 1);
    this.commit('flip-layer', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, axis, scaleX: layer.scaleX, scaleY: layer.scaleY };
  }

  // Send a layer (or the selected layers) all the way to the front or the back, keeping the
  // relative order of the layers being moved.
  moveLayersToEdge(ids = null, edge = 'front') {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const list = (ids && ids.length ? ids : (this.selectedLayerIds && this.selectedLayerIds.length ? this.selectedLayerIds : [this.doc.activeLayerId])).filter(Boolean);
    const moving = this.doc.layers.filter((l) => list.includes(l.id));
    if (!moving.length) return { ok: false, reason: 'noLayer' };
    if (moving.length === this.doc.layers.length) return { ok: true, changed: 0 };
    const rest = this.doc.layers.filter((l) => !list.includes(l.id));
    this.doc.layers = edge === 'back' ? [...moving, ...rest] : [...rest, ...moving];
    this.commit(`layer-${edge}`, { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, changed: moving.length, count: this.doc.layers.length };
  }

  nudgeLayer(id, dir) {
    if (moveLayerById(this.doc, id, dir)) {
      this.commit('reorder-layer');
      return true;
    }
    return false;
  }

  updateLayer(id, patch, { commit = true, label = 'layer-props', coalesce = true } = {}) {
    // A text layer's colour lives in `color` and its size in `size`. Callers that say `fill` or
    // `fontSize` used to be ignored, which painted white text on white and looked like a crash.
    if (patch && typeof patch === 'object') {
      const layer = findLayer(this.doc, id);
      if (layer && layer.type === 'text') {
        if (patch.fill != null && patch.color == null) patch = { ...patch, color: patch.fill };
        if (patch.fontSize != null && patch.size == null) patch = { ...patch, size: patch.fontSize };
      }
    }
    const layer = findLayer(this.doc, id);
    if (!layer) return null;
    Object.assign(layer, patch);
    if (commit) this.commit(label, { coalesce });
    else this.bus.emit('doc:changed', this.doc);
    return layer;
  }

  // Fill the canvas with a picture: scale it up until it covers both sides and centre it, so a
  // generated image can sit behind a headline instead of floating with empty margins.
  coverLayer(id = null) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer || layer.type !== 'raster') return { ok: false, reason: 'noImage' };
    const op = layer.ops.find((o) => o.type === 'image');
    if (!op || !op.w || !op.h) return { ok: false, reason: 'noImage' };
    const docW = this.doc.width, docH = this.doc.height;
    const scale = Math.max(docW / op.w, docH / op.h);
    const w = Math.round(op.w * scale), h = Math.round(op.h * scale);
    op.w = w; op.h = h;
    op.x = Math.round((docW - w) / 2);
    op.y = Math.round((docH - h) / 2);
    layer.x = 0; layer.y = 0; layer.w = docW; layer.h = docH;
    replayOps(layer);
    this.commit('cover-image');
    return { ok: true, w, h, x: op.x, y: op.y };
  }

  // The free generator stamps a small "pollinations.ai" mark in the bottom-right corner. There is
  // no parameter that removes it (measured: nologo / model / referrer all return the same bytes),
  // so the honest fix is the one a designer uses — crop that bottom band away. The picture is
  // scaled so the stamped strip falls below the canvas edge and the rest fills the frame.
  cropWatermarkBand(id = null, band = 0.055) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer || layer.type !== 'raster') return { ok: false, reason: 'noImage' };
    const op = layer.ops.find((o) => o.type === 'image');
    if (!op || !op.w || !op.h) return { ok: false, reason: 'noImage' };
    const frac = Math.min(0.2, Math.max(0.01, Number(band) || 0.055));
    const docW = this.doc.width, docH = this.doc.height;
    const keep = 1 - frac;
    const h = Math.round(docH / keep);
    const w = Math.round(op.w * (h / op.h));
    op.w = w; op.h = h;
    op.x = Math.round((docW - w) / 2);
    op.y = 0;
    layer.x = 0; layer.y = 0; layer.w = docW; layer.h = docH;
    replayOps(layer);
    this.commit('crop-watermark');
    return { ok: true, w, h, x: op.x, y: op.y, croppedPx: Math.round(h * frac) };
  }

  // ---------- smart objects ----------
  makeSmart(id = null) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.smartId) return { ok: false, reason: 'alreadySmart' };
    const created = convertToSmart(this.doc, layer);
    if (!created) return { ok: false, reason: 'notImage' };
    this.commit('smart-convert');
    return { ok: true, id: created };
  }

  replaceSmart(id, src, w, h) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer || !layer.smartId) return { ok: false, reason: 'notSmart' };
    const smartId = layer.smartId;
    const touched = replaceSmartSource(this.doc, smartId, src, w, h);
    this.commit('smart-replace');
    // The new bitmap decodes asynchronously: repaint every linked layer once it is ready.
    const img = new Image();
    img.onload = () => {
      for (const l of this.doc.layers) {
        if (l.smartId === smartId) replayOps(l);
      }
      this.bus.emit('doc:changed', this.doc);
    };
    img.src = src;
    return { ok: true, touched };
  }

  resetSmart(id = null) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer || !layer.smartId) return { ok: false, reason: 'notSmart' };
    resetSmartTransform(layer);
    this.commit('smart-reset');
    return { ok: true };
  }

  detachSmart(id = null) {
    const layer = findLayer(this.doc, id || this.doc.activeLayerId);
    if (!layer || !layer.smartId) return { ok: false, reason: 'notSmart' };
    detachSmart(layer);
    this.commit('smart-detach');
    return { ok: true };
  }

  // ---------- layer merging ----------
  // Merge a layer into the one below it: both are rendered, then the lower layer
  // keeps a single image op with the result.
  // ---------- document transforms ----------
  resizeCanvas(width, height, { scaleContent = false } = {}) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const res = resizeDocument(this.doc, width, height, { scaleContent });
    if (!res.changed) return { ok: false, reason: 'sameSize' };
    // A smart layout is a description, not coordinates: replay it on the new artboard so the
    // arrangement survives a resize instead of drifting off the edge (req. 49).
    if (this.doc.smartLayout && !scaleContent) {
      for (const r of reflow(this.doc.smartLayout, { width: this.doc.width, height: this.doc.height })) {
        const l = findLayer(this.doc, r.id);
        // Positions and sizes both come from the plan: a layout that has to shrink to fit the new
        // artboard must shrink the artwork with it, or the next replay starts from wrong sizes.
        if (l) { l.x = r.x; l.y = r.y; l.w = r.w; l.h = r.h; }
      }
    }
    this.deselect();
    this.commit('doc-resize', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: this.doc.width, height: this.doc.height };
  }

  // Crop the canvas to the box that actually holds artwork (every visible layer's bounds).
  cropCanvasToArtwork({ padding = 0 } = {}) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const pad = Math.max(0, Math.round(Number(padding) || 0));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const bottom = this.doc.layers[0] || null;
    const isBackdrop = (layer, b) => {
      if (layer !== bottom || !b || !Array.isArray(b.corners) || b.corners.length < 4) return false;
      const xs = b.corners.map((p) => p.x), ys = b.corners.map((p) => p.y);
      return Math.min(...xs) <= 0 && Math.min(...ys) <= 0
        && Math.max(...xs) >= this.doc.width && Math.max(...ys) >= this.doc.height;
    };
    for (const layer of this.doc.layers) {
      if (layer.visible === false) continue;
      const b = layerBounds(layer);
      // A bottom layer that already covers the whole canvas is the backdrop, not the artwork.
      if (isBackdrop(layer, b)) continue;
      // layerBounds gives the rotated corners, so the union is taken over those.
      const pts = (b && Array.isArray(b.corners) && b.corners.length)
        ? b.corners
        : (b ? [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }] : []);
      for (const pt of pts) {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        minX = Math.min(minX, pt.x);
        minY = Math.min(minY, pt.y);
        maxX = Math.max(maxX, pt.x);
        maxY = Math.max(maxY, pt.y);
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return { ok: false, reason: 'noArtwork' };
    const x = Math.max(0, Math.floor(minX) - pad);
    const y = Math.max(0, Math.floor(minY) - pad);
    const w = Math.min(this.doc.width - x, Math.ceil(maxX - minX) + pad * 2);
    const h = Math.min(this.doc.height - y, Math.ceil(maxY - minY) + pad * 2);
    const res = cropDocument(this.doc, { x, y, w, h });
    if (!res.changed) return { ok: false, reason: res.reason || 'sameRect' };
    this.deselect();
    this.commit('doc-crop-artwork', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: this.doc.width, height: this.doc.height, box: { x, y, w, h } };
  }

  // Add a margin around the whole design (before printing, for example).
  expandCanvas(margin = 40) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const res = expandDocument(this.doc, margin);
    if (!res.changed) return { ok: false, reason: res.reason || 'noMargin' };
    this.deselect();
    this.commit('doc-expand', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: this.doc.width, height: this.doc.height, margin: Math.round(Number(margin) || 0) };
  }

  // Crop the canvas to a rectangle (usually the current selection).
  cropCanvasTo(rect) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const res = cropDocument(this.doc, rect);
    if (!res.changed) return { ok: false, reason: res.reason || 'sameRect' };
    this.deselect();
    this.commit('doc-crop', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: this.doc.width, height: this.doc.height };
  }

  rotateCanvas(dir = 'cw') {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const res = transformDocument(this.doc, dir === 'ccw' ? 'rot-ccw' : 'rot-cw');
    this.deselect();
    this.commit('doc-rotate', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: this.doc.width, height: this.doc.height, droppedMasks: res.droppedMasks };
  }

  flipCanvas(axis = 'h') {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    transformDocument(this.doc, axis === 'v' ? 'flip-v' : 'flip-h');
    this.deselect();
    this.commit('doc-flip', { coalesce: false });
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true };
  }

  // ---------- layer effects ----------
  setLayerEffect(layerId, kind, patch = {}) {
    const layer = findLayer(this.doc, layerId);
    if (!layer || !['shadow', 'stroke', 'glow', 'overlay', 'gradientOverlay', 'innerShadow', 'bevel', 'patternOverlay', 'satin'].includes(kind)) return false;
    if (!layer.effects) layer.effects = { shadow: {}, stroke: {}, glow: {} };
    layer.effects[kind] = { ...(layer.effects[kind] || {}), ...patch };
    this.commit(`effect-${kind}`);
    return true;
  }

  // Apply one effects patch to every target layer as a single undo step (multi-select friendly).
  applyEffectsTo(ids, effects) {
    const list = (ids || []).map((id) => findLayer(this.doc, id)).filter(Boolean);
    const clean = effects && typeof effects === 'object' ? effects : null;
    if (!list.length || !clean) return { ok: false, reason: 'noLayers' };
    for (const layer of list) {
      layer.effects = { ...(layer.effects || {}), ...clean };
    }
    this.commit('fx-preset-batch', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, count: list.length };
  }

  // Same idea for a typography patch: only text layers take it, and the whole batch is one step.
  // Make the text fill its box: one undo step, and it says what it did.
  fitTextToBox(id = null) {
    const layer = findLayer(this.doc, id || this.doc?.activeLayerId);
    if (!layer || layer.type !== 'text') return { ok: false, reason: 'noText' };
    const res = fitTextSize(layer, { min: 6, max: 400 });
    if (!res || !Number.isFinite(res.size)) return { ok: false, reason: 'cannotFit' };
    if (Math.round(res.size) === Math.round(layer.size)) return { ok: false, reason: 'alreadyFits', size: Math.round(layer.size) };
    const before = Math.round(layer.size);
    this.updateLayer(layer.id, { size: Math.round(res.size) }, { label: 'text-fit', coalesce: false });
    return { ok: true, from: before, to: Math.round(res.size), width: res.width, height: res.height };
  }

  applyTextStyleTo(ids, patch) {
    const list = (ids || [])
      .map((id) => findLayer(this.doc, id))
      .filter((l) => l && l.type === 'text');
    if (!list.length || !patch || !Object.keys(patch).length) return { ok: false, reason: 'noTextLayers' };
    for (const layer of list) Object.assign(layer, patch);
    this.commit('text-style-batch', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, count: list.length };
  }

  resetLayerEffects(layerId) {
    const layer = findLayer(this.doc, layerId);
    if (!layer) return false;
    layer.effects = defaultEffects();
    this.commit('effects-reset');
    return true;
  }

  // ---------- layer groups ----------
  // A group is a named folder: its layers move together, and hiding the group
  // hides every layer inside it (each layer carries the derived `groupHidden`).
  ensureGroups() {
    if (!Array.isArray(this.doc.groups)) this.doc.groups = [];
    return this.doc.groups;
  }

  addGroup(name = '', { layerId = null } = {}) {
    if (!this.doc) return null;
    this.ensureGroups();
    const group = createGroup(this.doc, name || undefined);
    const target = layerId || this.doc.activeLayerId;
    if (target) {
      const layer = findLayer(this.doc, target);
      if (layer) { layer.group = group.id; layer.groupHidden = !group.visible; layer.groupOpacity = group.opacity == null ? 1 : group.opacity; layer.groupBlend = group.blend || 'normal'; }
    }
    this.commit('add-group');
    return group;
  }

  renameGroup(id, name) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.name = String(name || '').slice(0, 60) || group.name;
    this.commit('rename-group');
    return true;
  }

  // Group opacity and blend are derived onto every child, the same way groupHidden already is: the
  // renderer draws one flat list of layers and must not have to look the group up per layer.
  setGroupOpacity(id, value) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.opacity = Math.max(0, Math.min(1, Number(value)));
    for (const layer of groupLayers(this.doc, id)) layer.groupOpacity = group.opacity;
    this.commit('group-opacity');
    return group.opacity;
  }

  setGroupBlend(id, blend) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.blend = String(blend || 'normal');
    for (const layer of groupLayers(this.doc, id)) layer.groupBlend = group.blend;
    this.commit('group-blend');
    return group.blend;
  }

  setGroupCollapsed(id, collapsed) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.collapsed = collapsed !== false;
    this.commit('group-collapsed');
    return group.collapsed;
  }

  setGroupVisible(id, visible) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.visible = visible !== false;
    for (const layer of groupLayers(this.doc, id)) layer.groupHidden = !group.visible;
    this.commit('group-visible');
    return true;
  }

  setGroupCollapsed(id, collapsed) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    group.collapsed = collapsed === true;
    this.commit('group-collapsed');
    return true;
  }

  moveLayerToGroup(layerId, groupId) {
    const layer = findLayer(this.doc, layerId);
    if (!layer) return false;
    const group = groupId ? findGroup(this.doc, groupId) : null;
    layer.group = group ? group.id : null;
    layer.groupHidden = group ? !group.visible : false;
    this.commit('layer-to-group');
    return true;
  }

  // Deleting a group never deletes artwork: its layers go back to the root list.
  deleteGroup(id) {
    const group = findGroup(this.doc, id);
    if (!group) return false;
    for (const layer of groupLayers(this.doc, id)) { layer.group = null; layer.groupHidden = false; }
    this.doc.groups = this.doc.groups.filter((g) => g.id !== id);
    this.commit('delete-group');
    return true;
  }

  mergeDown(id = null) {
    const targetId = id || this.doc.activeLayerId;
    const index = this.doc.layers.findIndex((l) => l.id === targetId);
    if (index <= 0) return { ok: false, reason: 'noLayerBelow' };
    const upper = this.doc.layers[index];
    const lower = this.doc.layers[index - 1];
    if (upper.locked || lower.locked) return { ok: false, reason: 'lockedLayer' };
    const canvas = makeCanvas(this.doc.width, this.doc.height);
    const ctx = canvas.getContext('2d');
    drawLayer(ctx, lower, 1);
    drawLayer(ctx, upper, 1);
    const src = canvas.toDataURL('image/png');
    const merged = createRasterLayer(this.doc, { name: lower.name, w: this.doc.width, h: this.doc.height });
    merged.ops.push({ type: 'image', src, x: 0, y: 0, w: this.doc.width, h: this.doc.height });
    merged.opacity = 1;
    merged.blend = 'normal';
    this.doc.layers.splice(index - 1, 2, merged);
    this.doc.activeLayerId = merged.id;
    replayOps(merged);
    const probe = new Image();
    probe.onload = () => { replayOps(merged); this.bus.emit('doc:changed', this.doc); };
    probe.src = src;
    this.commit('merge-down');
    this.bus.emit('layer:selected', merged.id);
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, layers: this.doc.layers.length };
  }

  // Flatten everything into one layer (the document background stays on the doc).
  flattenLayers() {
    if (!this.doc || this.doc.layers.length < 2) return { ok: false, reason: 'nothingToFlatten' };
    const canvas = makeCanvas(this.doc.width, this.doc.height);
    const ctx = canvas.getContext('2d');
    for (const layer of this.doc.layers) drawLayer(ctx, layer, 1);
    const src = canvas.toDataURL('image/png');
    const flat = createRasterLayer(this.doc, { name: 'Flattened', w: this.doc.width, h: this.doc.height });
    flat.ops.push({ type: 'image', src, x: 0, y: 0, w: this.doc.width, h: this.doc.height });
    this.doc.layers = [flat];
    this.doc.activeLayerId = flat.id;
    replayOps(flat);
    const probe = new Image();
    probe.onload = () => { replayOps(flat); this.bus.emit('doc:changed', this.doc); };
    probe.src = src;
    this.commit('flatten');
    this.bus.emit('layer:selected', flat.id);
    this.bus.emit('doc:changed', this.doc);
    return { ok: true };
  }

  // ---------- perspective ----------
  startPerspective() {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (!layer.ops?.some((o) => o.type === 'image')) return { ok: false, reason: 'notImage' };
    this.persp = { layerId: layer.id, quad: defaultQuad(layer) };
    this.bus.emit('persp:changed', this.persp);
    this.bus.emit('doc:changed', this.doc);
    return { ok: true };
  }

  movePerspCorner(index, pt) {
    if (!this.persp) return false;
    this.persp.quad[index] = { x: Math.round(pt.x), y: Math.round(pt.y) };
    this.bus.emit('persp:changed', this.persp);
    return true;
  }

  cancelPerspective() {
    this.persp = null;
    this.bus.emit('persp:changed', null);
    this.bus.emit('doc:changed', this.doc);
  }

  applyPerspective() {
    if (!this.persp) return { ok: false, reason: 'noPersp' };
    const source = findLayer(this.doc, this.persp.layerId);
    if (!source) return { ok: false, reason: 'noLayer' };
    const bitmap = layerBitmap(source);
    if (!bitmap) return { ok: false, reason: 'noLayer' };
    const sx = source.scaleX || 1, sy = source.scaleY || 1;
    // quad is in document space; the bitmap is in layer space
    const quad = this.persp.quad.map((p) => ({ x: (p.x - source.x) / sx, y: (p.y - source.y) / sy }));
    const warped = warpPerspective(bitmap, quad);
    if (!warped) return { ok: false, reason: 'perspFailed' };
    const dataUrl = warped.canvas.toDataURL('image/png');
    const minX = Math.min(...this.persp.quad.map((p) => p.x));
    const minY = Math.min(...this.persp.quad.map((p) => p.y));
    const layer = createRasterLayer(this.doc, { name: `${source.name} · مصحّح`, w: warped.width, h: warped.height });
    layer.ops.push({ type: 'image', src: dataUrl, x: 0, y: 0, w: warped.width, h: warped.height });
    layer.x = Math.round(minX);
    layer.y = Math.round(minY);
    addLayer(this.doc, layer);
    replayOps(layer);
    const probe = new Image();
    probe.onload = () => {
      if (this.doc.layers.includes(layer)) {
        replayOps(layer);
        this.bus.emit('doc:changed', this.doc);
      }
    };
    probe.src = dataUrl;
    source.visible = false;
    this.persp = null;
    this.commit('perspective');
    this.bus.emit('persp:changed', null);
    this.bus.emit('layer:selected', layer.id);
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, width: warped.width, height: warped.height };
  }

  applyTemplate(template) {
    const doc = buildFromTemplate(template);
    this.setDocument(doc);
    this.autosave.schedule(doc);
    return doc;
  }

  insertShapePreset(preset, opts = {}) {
    if (!this.doc) return null;
    const nodes = presetNodes(preset, this.doc, opts);
    const layer = this.addLayer('path', {
      name: preset.id,
      nodes,
      closed: true,
      fill: this.toolSettings.shape.fill,
      stroke: this.toolSettings.shape.stroke,
      strokeWidth: this.toolSettings.shape.strokeWidth
    });
    return layer;
  }

  // ---------- rich text ----------
  applyTextRun({ start, end, style }) {
    const layer = this.active;
    if (!layer || layer.type !== 'text') return false;
    const s = Math.max(0, Math.min(start, layer.text.length));
    const e = Math.max(s, Math.min(end, layer.text.length));
    if (e <= s) return false;
    if (!Array.isArray(layer.runs)) layer.runs = [];
    // Keep the styles already on that range: applying colour must not drop bold.
    const existing = layer.runs.find((r) => s >= r.start && s < r.end) || {};
    const merged = { start: s, end: e };
    for (const key of ['bold', 'italic', 'color', 'size']) {
      if (style[key] !== undefined && style[key] !== null) merged[key] = style[key];
      else if (existing[key] !== undefined && existing[key] !== null) merged[key] = existing[key];
    }
    const next = [];
    for (const run of layer.runs) {
      if (run.end <= s || run.start >= e) { next.push(run); continue; }
      if (run.start < s) next.push({ ...run, end: s });
      if (run.end > e) next.push({ ...run, start: e });
    }
    next.push(merged);
    next.sort((a, b) => a.start - b.start);
    layer.runs = next;
    this.commit('text-run');
    return true;
  }

  clearTextRuns({ start = null, end = null } = {}) {
    const layer = this.active;
    if (!layer || layer.type !== 'text') return false;
    if (start === null) { layer.runs = []; this.commit('text-runs-clear'); return true; }
    const next = [];
    for (const run of layer.runs || []) {
      if (run.end <= start || run.start >= end) { next.push(run); continue; }
      if (run.start < start) next.push({ ...run, end: start });
      if (run.end > end) next.push({ ...run, start: end });
    }
    layer.runs = next;
    this.commit('text-runs-clear');
    return true;
  }

  // ---------- vector paths ----------
  activePath() {
    const layer = this.active;
    return layer && layer.type === 'path' ? layer : null;
  }

  addPathNode(pt, { coalesce = false } = {}) {
    let layer = this.activePath();
    if (!layer) layer = this.addLayer('path', { ...this.toolSettings.pen, nodes: [] });
    layer.nodes.push({ x: Math.round(pt.x), y: Math.round(pt.y), inX: 0, inY: 0, outX: 0, outY: 0, smooth: true });
    this.commit('path-node', { coalesce });
    return { layer, index: layer.nodes.length - 1 };
  }

  closePath() {
    const layer = this.activePath();
    if (!layer || layer.nodes.length < 3) return false;
    layer.closed = true;
    this.commit('path-close');
    return true;
  }

  deleteLastNode() {
    const layer = this.activePath();
    if (!layer || !layer.nodes.length) return false;
    layer.nodes.pop();
    this.commit('path-delete-node');
    return true;
  }

  // ---------- filters ----------
  setFilters(patch, { coalesce = true } = {}) {
    const layer = this.active;
    if (!layer) return false;
    layer.filters = { ...defaultFilters(), ...layer.filters, ...patch };
    this.commit('filters', { coalesce });
    return true;
  }

  // Smart layout (req. 49): arrange the visible layers on a grid inside the artboard. One commit, so a
  // single undo puts every layer back where it was.
  async autoLayoutLayers({ gap = 24 } = {}) {
    const { gridRects } = await import('../engines/arrange.js');
    const layers = (this.doc?.layers || []).filter((l) => l.visible !== false);
    if (layers.length < 2) return { ok: false, reason: 'tooFewLayers' };
    const rects = layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.width || l.w || 1, h: l.height || l.h || 1 }));
    const placed = gridRects(rects, { left: 0, top: 0, right: this.doc.width, bottom: this.doc.height }, { gap });
    // Written straight onto the layers and committed once: updateLayer() commits per call, which turned
    // one arrangement into five history steps, so a single undo only put one layer back.
    for (const p of placed) {
      const layer = this.doc.layers.find((l) => l.id === p.id);
      if (layer) { layer.x = p.x; layer.y = p.y; }
    }
    this.commit('auto-layout', { coalesce: false });
    return { ok: true, count: placed.length };
  }

  // "Reset filters" in the filters panel clears the presets it also offers, which write
  // colour adjustments rather than filters. Resetting only layer.filters left a cinematic
  // look on the layer after the button said it was reset.
  resetFilters() {
    const layer = this.active;
    if (!layer) return false;
    layer.filters = defaultFilters();
    layer.adjust = { ...EMPTY_ADJUST };
    this.commit('filters-reset');
    return true;
  }

  // ---------- masks ----------
  setMaskEditing(on) {
    const layer = this.active;
    this.maskEditing = !!on && !!(layer && layer.mask && layer.mask.enabled);
    this.bus.emit('mask:editing', this.maskEditing);
  }

  addMask() {
    const layer = this.active;
    if (!layer) return false;
    if (!layer.mask) layer.mask = defaultMask();
    layer.mask.enabled = true;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('mask-add');
    this.setMaskEditing(true);
    return true;
  }

  removeMask() {
    const layer = this.active;
    if (!layer?.mask) return false;
    layer.mask = null;
    this.setMaskEditing(false);
    this.commit('mask-remove');
    return true;
  }

  resetMask() {
    const layer = this.active;
    if (!layer?.mask) return false;
    layer.mask.ops = [];
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('mask-reset');
    return true;
  }

  invertMask() {
    const layer = this.active;
    if (!layer?.mask) return false;
    layer.mask.invert = !layer.mask.invert;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('mask-invert');
    return true;
  }

  // Background removal: flood-select from the edges or from a tapped point, then
  // bake the result into the layer mask (reversible, never destroys the pixels).
  async removeBackground({ mode = 'edges', seed = null } = {}) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.locked) return { ok: false, reason: 'lockedLayer' };
    const cfg = this.toolSettings.wand;
    const bitmap = layerBitmap(layer);
    if (!bitmap) return { ok: false, reason: 'noLayer' };
    const { dataUrl, removed } = buildRemovalMask(bitmap, {
      mode, seed, tolerance: cfg.tolerance, feather: cfg.feather
    });
    if (!removed) return { ok: false, reason: 'bgNothing' };
    ensureMask(layer);
    layer.mask.ops.push({ type: 'image', mode: 'hide', src: dataUrl });
    layer.mask.enabled = true;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('bg-remove');
    return { ok: true, removed };
  }

  // Background removal with a real model (u2netp, on the device). Same non-destructive path as
  // the flood-fill version: the answer becomes a mask op, the pixels stay untouched.
  async removeBackgroundWithModel({ onProgress = null } = {}) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.locked) return { ok: false, reason: 'lockedLayer' };
    const bitmap = layerBitmap(layer);
    if (!bitmap) return { ok: false, reason: 'noLayer' };
    const { removeBackgroundModel } = await import('../engines/bg-model-engine.js');
    const res = await removeBackgroundModel(bitmap, { onProgress });
    if (!res.ok) return res;
    // The mask op reads the ALPHA channel: opaque where the background should disappear.
    const cv = document.createElement('canvas');
    cv.width = res.width; cv.height = res.height;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(res.width, res.height);
    for (let i = 0; i < res.width * res.height; i += 1) {
      const o = i * 4;
      // u2netp returns "this pixel is the subject"; the mask op wants "hide this pixel",
      // so the value is flipped: the background goes, the subject stays.
      const a = Math.round((1 - res.mask[i]) * 255);
      img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = a;
    }
    ctx.putImageData(img, 0, 0);
    ensureMask(layer);
    layer.mask.ops.push({ type: 'image', mode: 'hide', src: cv.toDataURL('image/png') });
    layer.mask.enabled = true;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('bg-remove-model');
    return { ok: true, ms: res.ms, width: res.width, height: res.height };
  }

  // ---------- the on-device model slots (req. 113) ----------
  // One contract, three slots, from js/engines/ai-models.js. The engine modules register themselves
  // when they are imported, and they are imported here — never at boot — so nothing downloads until
  // somebody presses the button. Every call reports its own milliseconds back to the panel.
  async _aiSlot(slot, { onProgress = null, options = {} } = {}) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.locked) return { ok: false, reason: 'lockedLayer' };
    const bitmap = layerBitmap(layer);
    if (!bitmap || !bitmap.width || !bitmap.height) return { ok: false, reason: 'noPixels' };
    const loaders = {
      matte: () => import('../engines/ai-modnet.js'),
      upscale: () => import('../engines/ai-upscale.js'),
      depth: () => import('../engines/ai-depth.js')
    };
    const load = loaders[slot];
    if (!load) return { ok: false, reason: 'unknownSlot' };
    await load();
    const { runModel } = await import('../engines/ai-models.js');
    return runModel(slot, { image: bitmap, width: bitmap.width, height: bitmap.height }, { ...options, onProgress });
  }

  // The matte model returns "this pixel is the subject" in the ALPHA channel; a mask op in this app
  // hides where the image is opaque, so the alpha is flipped once, here, and nowhere else.
  async matteWithAiModel({ onProgress = null } = {}) {
    const res = await this._aiSlot('matte', { onProgress });
    if (!res.ok) return res;
    const layer = this.active;
    const cv = makeCanvas(res.image.width, res.image.height);
    const ctx = cv.getContext('2d');
    ctx.drawImage(res.image, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height);
    for (let i = 3; i < data.data.length; i += 4) data.data[i] = 255 - data.data[i];
    ctx.putImageData(data, 0, 0);
    ensureMask(layer);
    layer.mask.ops.push({ type: 'image', mode: 'hide', src: cv.toDataURL('image/png') });
    layer.mask.enabled = true;
    layer.mask.rev = (layer.mask.rev || 0) + 1;
    this.commit('mask-ai-model');
    return { ok: true, ms: res.ms, width: cv.width, height: cv.height };
  }

  // ×2 only, and a hard input ceiling: past it the model takes minutes on a phone, and a button that
  // looks frozen is worse than a button that says why it will not start.
  async upscaleWithAiModel({ onProgress = null, max = 1024 } = {}) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    const bitmap = layerBitmap(layer);
    if (!bitmap) return { ok: false, reason: 'noPixels' };
    if (Math.max(bitmap.width, bitmap.height) > max) return { ok: false, reason: 'tooLarge', max };
    const res = await this._aiSlot('upscale', { onProgress, options: { scale: 2 } });
    if (!res.ok) return res;
    const out = res.image;
    const w = out.width, h = out.height;
    layer.ops = [{ type: 'image', src: out.toDataURL('image/png'), x: 0, y: 0, w, h }];
    layer.w = w;
    layer.h = h;
    replayOps(layer);
    this.commit('ai-upscale');
    return { ok: true, ms: res.ms, width: w, height: h, from: `${bitmap.width}x${bitmap.height}` };
  }

  // The depth map lands as its own layer, in the same place, so it can drive a mask or a blur.
  async depthWithAiModel({ onProgress = null } = {}) {
    const source = this.active;
    const res = await this._aiSlot('depth', { onProgress });
    if (!res.ok) return res;
    const out = res.image;
    const w = out.width, h = out.height;
    const next = createRasterLayer(this.doc, { name: uniqueName(this.doc, 'depth'), w, h });
    next.x = source.x;
    next.y = source.y;
    next.ops = [{ type: 'image', src: out.toDataURL('image/png'), x: 0, y: 0, w, h }];
    replayOps(next);
    // createRasterLayer builds the layer; putting it in the document is this method's job. It goes
    // directly above the photo it was read from, so the depth map sits where it belongs.
    const at = this.doc.layers.findIndex((l) => l.id === source.id);
    this.doc.layers.splice(at >= 0 ? at + 1 : this.doc.layers.length, 0, next);
    this.activeLayerId = next.id;
    this.commit('ai-depth');
    return { ok: true, ms: res.ms, width: w, height: h, layerId: next.id };
  }

  // Smart layer detection: read the flattened design (or one raster layer), find its elements,
  // and turn them into layers that keep their original coordinates. An extracted layer is an
  // approximation and carries that flag; the source is hidden, never deleted.
  async detectSmartLayers({ scope = 'auto', tolerance, minAreaRatio, maxElements } = {}) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const sel = this.active;
    const useSelection = scope === 'selection' || (scope === 'auto' && sel && sel.type === 'raster' && !sel.locked);
    let image = null;
    let source = null;
    if (useSelection && sel) {
      const bitmap = layerBitmap(sel);
      if (bitmap && bitmap.width && bitmap.height) {
        image = bitmap.getContext('2d').getImageData(0, 0, bitmap.width, bitmap.height);
        source = { layerId: sel.id, x: sel.x, y: sel.y, scale: 1, from: 'layer' };
      }
    }
    if (!image) {
      const scale = Math.min(1, 1024 / Math.max(this.doc.width, this.doc.height));
      const canvas = flatten(this.doc, { scale, opaque: false });
      image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      source = { layerId: null, x: 0, y: 0, scale, from: 'document' };
    }
    const seg = segmentImage(image, { tolerance, minAreaRatio, maxElements });
    seg.image = image;
    return { ok: true, seg, source };
  }

  // Turn a detection into real layers. include = element indexes to keep; null means all.
  applySmartLayers(detection, { include = null, includeBackground = true, hideSource = true, names = {} } = {}) {
    if (!detection || !detection.seg) return { ok: false, reason: 'noDetection' };
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const { seg, source } = detection;
    const image = seg.image;
    const scale = source.scale || 1;
    const picked = seg.elements.filter((el) => !include || include.includes(el.index));
    const created = [];
    const put = (name, dataUrl, x, y, w, h) => {
      const layer = createRasterLayer(this.doc, { name, w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) });
      layer.ops.push({ type: 'image', src: dataUrl, x: 0, y: 0, w: layer.w, h: layer.h });
      layer.x = Math.round(x);
      layer.y = Math.round(y);
      layer.name = uniqueName(this.doc, name);
      layer.approx = true;
      addLayer(this.doc, layer);
      replayOps(layer);
      // The cut-out PNG decodes asynchronously: repaint the layer when it lands, or the new
      // layer would show up empty until something else happens to redraw it.
      const probe = new Image();
      probe.onload = () => {
        if (this.doc && this.doc.layers.includes(layer)) {
          replayOps(layer);
          this.bus.emit('doc:changed', this.doc);
        }
      };
      probe.src = dataUrl;
      created.push(layer);
      return layer;
    };
    if (includeBackground) {
      put(names.background || t('smartLayerBg'), backgroundToDataUrl(image, seg), source.x, source.y, image.width / scale, image.height / scale);
    }
    for (const el of picked) {
      put(names[el.kind] || t('smartLayerElement'), elementToDataUrl(image, seg, el),
        source.x + el.x / scale, source.y + el.y / scale, el.w / scale, el.h / scale);
    }
    if (hideSource && source.layerId) {
      const src = findLayer(this.doc, source.layerId);
      if (src) src.visible = false;
    }
    delete seg.image;
    this.commit('smart-layers');
    return { ok: true, count: created.length, ids: created.map((l) => l.id), approx: true };
  }

  // Edit engine — a proposal waits here until the user approves it. Nothing is applied by staging.
  stageSuggestion(suggestion) {
    if (!this.edits) this.edits = makeEditSession();
    const out = stageSuggestion(this.edits, suggestion);
    this.bus.emit('edits:changed', this.edits);
    return out;
  }

  clearStagedEdits() {
    if (!this.edits) this.edits = makeEditSession();
    clearSession(this.edits);
    this.bus.emit('edits:changed', this.edits);
    return true;
  }

  get hasStagedEdits() {
    return isStaged(this.edits);
  }

  stagedEditRows() {
    return stagedRows(this.doc, this.edits);
  }

  // A row can be left out of the proposal from the review panel.
  setStagedIncluded(index, include) {
    if (!this.edits) return { ok: false, reason: 'nothingStaged' };
    const out = setEntryIncluded(this.edits, index, include);
    this.bus.emit('edits:changed', this.edits);
    return out;
  }

  get stagedIncludedCount() {
    return includedCount(this.edits);
  }

  applyStagedEdits() {
    if (!this.edits) return { ok: false, reason: 'nothingStaged' };
    const out = applySession(this, this.edits);
    this.bus.emit('edits:changed', this.edits);
    return out;
  }

  // ---------- face swap ----------
  // The swapped photo replaces the picture inside the layer the user picked, and it arrives as a
  // staged suggestion first: one press to keep it, one press to throw it away, and one undo step.
  faceSwapTarget() {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (!layer.ops || !layer.ops.some((o) => o.type === 'image')) return { ok: false, reason: 'notImage' };
    const bitmap = layerBitmap(layer);
    if (!bitmap) return { ok: false, reason: 'notImage' };
    return { ok: true, layerId: layer.id, name: layer.name, width: bitmap.width, height: bitmap.height, bitmap };
  }

  stageFaceSwap(layerId, dataUrl, { title = t('faceSwap'), why = '' } = {}) {
    const layer = findLayer(this.doc, layerId);
    if (!layer || !Array.isArray(layer.ops)) return { ok: false, reason: 'noLayer' };
    const idx = layer.ops.findIndex((o) => o.type === 'image');
    if (idx === -1) return { ok: false, reason: 'notImage' };
    const before = { ops: layer.ops.map((o) => ({ ...o })) };
    const afterOps = layer.ops.map((o) => ({ ...o }));
    afterOps[idx] = { ...afterOps[idx], src: dataUrl };
    const staged = this.stageSuggestion({
      id: 'face-swap',
      title,
      why,
      kind: 'image',
      confidence: 1,
      changes: [{ layerId, before, after: { ops: afterOps } }]
    });
    return { ...staged, layerId };
  }

  applyFaceSwap(layerId, dataUrl) {
    const staged = this.stageFaceSwap(layerId, dataUrl);
    if (!staged.ok) return staged;
    const out = this.applyStagedEdits();
    if (!out.ok) return out;
    const layer = findLayer(this.doc, layerId);
    if (layer) { replayOps(layer); this.bus.emit('doc:changed', this.doc); }
    return out;
  }

  // Bind a text layer to a path layer: the text follows the curve. The nodes are copied into the
  // text layer's own space, so the text keeps its shape even if the path is moved or deleted.
  bindTextToPath(textLayerId, pathLayerId) {
    const text = findLayer(this.doc, textLayerId);
    const path = findLayer(this.doc, pathLayerId);
    if (!text || text.type !== 'text') return { ok: false, reason: 'noTextLayer' };
    if (!path || !Array.isArray(path.nodes) || path.nodes.length < 2) return { ok: false, reason: 'noPathLayer' };
    // The text layer grows to the path's own box, so the curve is inside the layer that draws it.
    const xs = path.nodes.map((n) => n.x);
    const ys = path.nodes.map((n) => n.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const maxX = Math.max(...xs), maxY = Math.max(...ys);
    const pad = Math.round(Math.max(20, (text.size || 48) * 0.6));
    text.x = Math.round((path.x || 0) + minX - pad);
    text.y = Math.round((path.y || 0) + minY - pad);
    text.w = Math.max(1, Math.round(maxX - minX + pad * 2));
    text.h = Math.max(1, Math.round(maxY - minY + pad * 2));
    const dx = (path.x || 0) - text.x;
    const dy = (path.y || 0) - text.y;
    text.textPath = {
      from: path.id,
      closed: !!path.closed,
      offset: 0,
      nodes: path.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy }))
    };
    text.rev = (text.rev || 0) + 1;
    this.commit('text-path');
    return { ok: true, nodes: text.textPath.nodes.length };
  }

  clearTextPath(textLayerId) {
    const text = findLayer(this.doc, textLayerId);
    if (!text || !text.textPath) return { ok: false, reason: 'noPath' };
    delete text.textPath;
    text.rev = (text.rev || 0) + 1;
    this.commit('text-path-off');
    return { ok: true };
  }

  setTextPathOffset(textLayerId, offset) {
    const text = findLayer(this.doc, textLayerId);
    if (!text || !text.textPath) return false;
    text.textPath.offset = Math.max(0, Number(offset) || 0);
    text.rev = (text.rev || 0) + 1;
    this.commit('text-path-offset', { coalesce: true });
    return true;
  }

  // Print bleed: pixels added around the artwork on export.
  // ---- free guides -------------------------------------------------------------------------
  // A guide is a line the user placed: it draws on the canvas and snaps like a layer edge.
  addGuide(axis, pos) {
    if (!this.doc) return null;
    const value = Math.round(Number(pos));
    if (!Number.isFinite(value)) return null;
    if (!Array.isArray(this.doc.guides)) this.doc.guides = [];
    if (this.doc.guides.length >= 60) return null;
    const guide = {
      id: `guide-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`,
      axis: axis === 'y' ? 'y' : 'x',
      pos: Math.max(0, Math.min(axis === 'y' ? this.doc.height : this.doc.width, value))
    };
    this.doc.guides.push(guide);
    this.commit('guide-add');
    this.bus.emit('doc:changed', this.doc);
    return guide;
  }

  moveGuide(id, pos) {
    if (!this.doc || !Array.isArray(this.doc.guides)) return false;
    const guide = this.doc.guides.find((g) => g.id === id);
    if (!guide) return false;
    const max = guide.axis === 'y' ? this.doc.height : this.doc.width;
    const value = Math.max(0, Math.min(max, Math.round(Number(pos))));
    if (!Number.isFinite(value) || value === guide.pos) return false;
    guide.pos = value;
    this.commit('guide-move', { coalesce: true });
    this.bus.emit('doc:changed', this.doc);
    return true;
  }

  removeGuide(id) {
    if (!this.doc || !Array.isArray(this.doc.guides)) return false;
    const before = this.doc.guides.length;
    this.doc.guides = this.doc.guides.filter((g) => g.id !== id);
    if (this.doc.guides.length === before) return false;
    this.commit('guide-remove');
    this.bus.emit('doc:changed', this.doc);
    return true;
  }

  clearGuides() {
    if (!this.doc || !Array.isArray(this.doc.guides) || !this.doc.guides.length) return false;
    this.doc.guides = [];
    this.commit('guide-clear');
    this.bus.emit('doc:changed', this.doc);
    return true;
  }

  setBleed(bleed) {
    if (!this.doc) return false;
    const n = (v) => Math.max(0, Math.min(400, Math.round(Number(v) || 0)));
    this.doc.bleed = { top: n(bleed.top), right: n(bleed.right), bottom: n(bleed.bottom), left: n(bleed.left) };
    this.commit('bleed');
    return true;
  }

  // ---- pages -------------------------------------------------------------------------------
  // A page is a saved set of layers and groups. The page being edited always keeps its layers in
  // doc.layers, so every existing feature keeps working without knowing pages exist.
  ensurePages() {
    if (!this.doc) return [];
    if (!Array.isArray(this.doc.pages) || !this.doc.pages.length) {
      this.doc.pages = [{ id: makeId('page'), name: 'صفحة ١', layers: this.doc.layers, groups: this.doc.groups }];
      this.doc.activePage = 0;
    }
    return this.doc.pages;
  }

  pageCount() {
    return this.ensurePages().length;
  }

  snapshotActivePage() {
    const pages = this.ensurePages();
    const i = this.doc.activePage || 0;
    if (pages[i]) { pages[i].layers = this.doc.layers; pages[i].groups = this.doc.groups; }
  }

  addPage({ name = '' } = {}) {
    if (!this.doc) return null;
    const pages = this.ensurePages();
    this.snapshotActivePage();
    const page = { id: makeId('page'), name: name || `صفحة ${pages.length + 1}`, layers: [], groups: [] };
    pages.push(page);
    this.doc.activePage = pages.length - 1;
    this.doc.layers = page.layers;
    this.doc.groups = page.groups;
    this.doc.activeLayerId = null;
    this.commit('page-add');
    return page;
  }

  switchPage(index) {
    const pages = this.ensurePages();
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= pages.length) return false;
    if (i === (this.doc.activePage || 0)) return true;
    this.snapshotActivePage();
    this.doc.activePage = i;
    const page = pages[i];
    this.doc.layers = page.layers || [];
    this.doc.groups = page.groups || [];
    this.doc.activeLayerId = this.doc.layers.length ? this.doc.layers[this.doc.layers.length - 1].id : null;
    this.commit('page-switch');
    return true;
  }

  // A real copy of a page: deep-cloned layers (no shared ops arrays, no shared canvases) and
  // its groups re-created with fresh ids. The old panel did a shallow spread, so a stroke on the
  // copy also showed up on the original page.
  duplicatePage(index = null) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const pages = this.ensurePages();
    this.snapshotActivePage();
    const i = index == null ? (this.doc.activePage || 0) : Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= pages.length) return { ok: false, reason: 'noPage' };
    const src = pages[i];
    const payload = {
      kind: 'pixexls-layers',
      version: 1,
      from: { page: i, docName: this.doc.name || '' },
      groups: (src.groups || []).map((g) => ({ ...g })),
      layers: (src.layers || []).map((l) => {
        const copy = JSON.parse(JSON.stringify(l));
        for (const key of Object.keys(copy)) {
          if (key === 'canvas' || key === 'bitmap' || /Canvas$/.test(key)) delete copy[key];
        }
        delete copy._shapeKey;
        return copy;
      })
    };
    const copy = { id: makeId('page'), name: `${src.name || `صفحة ${i + 1}`} نسخة`.slice(0, 40), layers: [], groups: [] };
    const created = importLayers(copy, payload, { offset: 0 });
    pages.splice(i + 1, 0, copy);
    this.doc.activePage = i + 1;
    this.doc.layers = copy.layers;
    this.doc.groups = copy.groups;
    this.doc.activeLayerId = created.length ? created[created.length - 1].id : null;
    this.commit('page-duplicate', { coalesce: false });
    return { ok: true, page: i + 1, layers: created.length, groups: copy.groups.length };
  }

  // Move a page up or down in the book; the open page follows it.
  movePage(index, delta) {
    const pages = this.ensurePages();
    const from = Number(index);
    const to = from + Number(delta || 0);
    if (!Number.isInteger(from) || from < 0 || from >= pages.length) return { ok: false, reason: 'noPage' };
    if (!Number.isInteger(to) || to < 0 || to >= pages.length) return { ok: false, reason: 'noPage' };
    if (from === to) return { ok: true, page: from };
    this.snapshotActivePage();
    const active = this.doc.activePage || 0;
    const [moved] = pages.splice(from, 1);
    pages.splice(to, 0, moved);
    let nextActive = active;
    if (active === from) nextActive = to;
    else if (from < active && to >= active) nextActive = active - 1;
    else if (from > active && to <= active) nextActive = active + 1;
    this.doc.activePage = nextActive;
    this.doc.layers = pages[nextActive].layers || [];
    this.doc.groups = pages[nextActive].groups || [];
    this.commit('page-move', { coalesce: false });
    return { ok: true, page: to, active: nextActive };
  }

  deletePage(index) {
    const pages = this.ensurePages();
    if (pages.length <= 1) return { ok: false, reason: 'lastPage' };
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= pages.length) return { ok: false, reason: 'noPage' };
    pages.splice(i, 1);
    const next = Math.max(0, Math.min(pages.length - 1, i === 0 ? 0 : i - 1));
    this.doc.activePage = next;
    this.doc.layers = pages[next].layers || [];
    this.doc.groups = pages[next].groups || [];
    this.doc.activeLayerId = this.doc.layers.length ? this.doc.layers[this.doc.layers.length - 1].id : null;
    this.commit('page-delete');
    return { ok: true, count: pages.length };
  }

  renamePage(index, name) {
    const pages = this.ensurePages();
    const page = pages[Number(index)];
    if (!page) return false;
    page.name = String(name || page.name).slice(0, 40);
    this.commit('page-rename');
    return true;
  }

  // A reference image for comparison — saved with the project, never drawn on the canvas.
  setReference(ref) {
    if (!this.doc) return false;
    this.doc.reference = ref ? { ...ref, addedAt: new Date().toISOString() } : null;
    this.commit('reference');
    return true;
  }

  setAdjust(patch, { coalesce = true } = {}) {
    const layer = this.active;
    if (!layer) return false;
    layer.adjust = { ...EMPTY_ADJUST, ...layer.adjust, ...patch };
    this.commit('adjust', { coalesce });
    return true;
  }

  resetAdjust() {
    const layer = this.active;
    if (!layer) return false;
    layer.adjust = { ...EMPTY_ADJUST };
    this.commit('adjust-reset');
    return true;
  }

  // ---------- local edits (req. 20): change one region, leave the rest alone ----------
  addLocalEdit(edit = {}) {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (!['raster', 'image', 'video'].includes(layer.type) && !layer.canvas) return { ok: false, reason: 'noPixels' };
    const clean = {
      id: `le-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      shape: edit.shape || { kind: 'all' },
      inverted: !!edit.inverted,
      feather: Math.max(0, Math.min(200, Number(edit.feather) || 0)),
      brightness: Number(edit.brightness) || 0,
      contrast: Number(edit.contrast) || 0,
      saturation: Number(edit.saturation) || 0,
      hue: Number(edit.hue) || 0,
      blur: Math.max(0, Math.min(60, Number(edit.blur) || 0))
    };
    const values = [clean.brightness, clean.contrast, clean.saturation, clean.hue, clean.blur];
    if (!values.some((v) => v !== 0)) return { ok: false, reason: 'noChange' };
    layer.localEdits = [...(layer.localEdits || []), clean];
    this.commit('local-edit');
    return { ok: true, edit: clean, count: layer.localEdits.length };
  }

  removeLocalEdit(id) {
    const layer = this.active;
    if (!layer || !Array.isArray(layer.localEdits)) return { ok: false, reason: 'noEdits' };
    const next = layer.localEdits.filter((e) => e.id !== id);
    if (next.length === layer.localEdits.length) return { ok: false, reason: 'notFound' };
    layer.localEdits = next;
    this.commit('local-edit-remove');
    return { ok: true, count: next.length };
  }

  clearLocalEdits() {
    const layer = this.active;
    if (!layer || !Array.isArray(layer.localEdits) || !layer.localEdits.length) return { ok: false, reason: 'noEdits' };
    const had = layer.localEdits.length;
    layer.localEdits = [];
    this.commit('local-edit-clear');
    return { ok: true, removed: had };
  }

  // ---------- selection ----------
  setSelectCombine(mode) {
    this.selectCombine = ['new', 'add', 'subtract'].includes(mode) ? mode : 'new';
    this.bus.emit('select:combine', this.selectCombine);
  }

  // Grow or shrink the current selection by N pixels.
  expandSelection(delta) {
    const sel = this.selection;
    if (!sel.active) return { ok: false, reason: 'noSelection' };
    const ok = sel.expand(Number(delta) || 0);
    if (!ok) return { ok: false, reason: 'selectionTooSmall' };
    this.bus.emit('selection:changed');
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, delta: Number(delta) || 0 };
  }

  // Invert the current selection (everything outside it becomes selected).
  invertSelection() {
    const sel = this.selection;
    if (!sel.active) return { ok: false, reason: 'noSelection' };
    sel.inverted = !sel.inverted;
    sel.docW = this.doc.width;
    sel.docH = this.doc.height;
    sel.rev += 1;
    this.bus.emit('selection:changed');
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, inverted: sel.inverted };
  }

  // ---------- clipboard: copy / cut / paste inside the selection ----------
  // Points of the current selection in DOC space (rect, lasso or path selection).
  selectionPoints() {
    const sel = this.selection;
    if (!sel.active) return null;
    if (Array.isArray(sel.points) && sel.points.length >= 3 && sel.mode !== 'rect') {
      return sel.points.map((p) => ({ x: p.x, y: p.y }));
    }
    if (sel.bounds) {
      const b = sel.bounds;
      return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
    }
    return null;
  }

  copySelection() {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    const pts = this.selectionPoints();
    if (!pts) return { ok: false, reason: 'noSelection' };
    const inverted = !!this.selection.inverted;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const bx = inverted ? 0 : Math.min(...xs);
    const by = inverted ? 0 : Math.min(...ys);
    const w = inverted ? this.doc.width : Math.max(2, Math.round(Math.max(...xs) - bx));
    const h = inverted ? this.doc.height : Math.max(2, Math.round(Math.max(...ys) - by));
    const src = layerBitmap(layer);
    if (!src) return { ok: false, reason: 'noPixels' };
    const out = makeCanvas(w, h);
    const ctx = out.getContext('2d');
    const region = new Path2D();
    region.moveTo(pts[0].x - bx, pts[0].y - by);
    for (let i = 1; i < pts.length; i += 1) region.lineTo(pts[i].x - bx, pts[i].y - by);
    region.closePath();
    ctx.save();
    if (this.selection.inverted) {
      const outer = new Path2D();
      outer.rect(-bx, -by, this.doc.width, this.doc.height);
      outer.addPath(region);
      ctx.clip(outer, 'evenodd');
    } else {
      ctx.clip(region);
    }
    // layer bitmaps are layer-local; shift them so the selection lands at 0,0
    ctx.drawImage(src, Math.round(layer.x - bx), Math.round(layer.y - by));
    ctx.restore();
    this.clipboard = { canvas: out, x: bx, y: by, w, h };
    return { ok: true, w, h };
  }

  // Fill the current selection with a colour (optionally with soft edges).
  fillSelection({ color = null, feather = 0, opacity = 1 } = {}) {
    const layer = this.active;
    if (!layer || layer.type !== 'raster') return { ok: false, reason: 'rasterOnly' };
    // A locked layer refuses every edit — brush strokes already did, filling did not.
    if (layer.locked) return { ok: false, reason: 'lockedLayer' };
    const pts = this.selectionPoints();
    if (!pts) return { ok: false, reason: 'noSelection' };
    const paint = color || this.toolSettings.brush.color || '#8b5cf6';
    layer.ops = layer.ops || [];
    layer.ops.push({
      type: 'fill-region',
      points: pts.map((p) => ({ x: p.x - layer.x, y: p.y - layer.y })),
      color: paint,
      inverted: !!this.selection.inverted,
      canvasW: layer.w,
      canvasH: layer.h,
      feather: Math.max(0, Math.min(60, Number(feather) || 0)),
      opacity: Math.max(0, Math.min(1, Number(opacity) || 1))
    });
    replayOps(layer);
    this.commit('fill-selection', { coalesce: false });
    return { ok: true, color: paint, feather: feather || 0 };
  }

  // Move the selected pixels onto their own new layer (keeps the source intact).
  selectionToLayer() {
    const layer = this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    const copied = this.copySelection();
    if (!copied.ok) return copied;
    const clip = this.clipboard;
    const src = clip.canvas.toDataURL('image/png');
    const next = createRasterLayer(this.doc, { name: 'من التحديد', x: clip.x, y: clip.y, w: clip.w, h: clip.h });
    next.ops = [{ type: 'image', src, x: 0, y: 0, w: clip.w, h: clip.h }];
    addLayer(this.doc, next);
    replayOps(next);
    const probe = new Image();
    probe.onload = () => {
      if (this.doc.layers.includes(next)) { replayOps(next); this.bus.emit('doc:changed', this.doc); }
    };
    probe.src = src;
    this.commit('selection-to-layer', { coalesce: false });
    this.bus.emit('layer:selected', next.id);
    return { ok: true, id: next.id, w: clip.w, h: clip.h };
  }

  cutSelection() {
    const layer = this.active;
    if (!layer || layer.type !== 'raster') return { ok: false, reason: 'rasterOnly' };
    const copied = this.copySelection();
    if (!copied.ok) return copied;
    const pts = this.selectionPoints().map((p) => ({ x: p.x - layer.x, y: p.y - layer.y }));
    layer.ops = layer.ops || [];
    layer.ops.push({ type: 'erase-region', points: pts, inverted: !!this.selection.inverted, canvasW: layer.w, canvasH: layer.h });
    replayOps(layer);
    this.commit('cut-selection', { coalesce: false });
    return { ok: true, w: copied.w, h: copied.h };
  }

  pasteClipboard() {
    const clip = this.clipboard;
    if (!clip || !clip.canvas) return { ok: false, reason: 'emptyClipboard' };
    const src = clip.canvas.toDataURL('image/png');
    const layer = createRasterLayer(this.doc, { name: 'ملصق', x: clip.x, y: clip.y, w: clip.w, h: clip.h });
    layer.ops = [{ type: 'image', src, x: 0, y: 0, w: clip.w, h: clip.h }];
    addLayer(this.doc, layer);
    replayOps(layer);
    // repaint as soon as the pasted bitmap decodes (same path as image import)
    const probe = new Image();
    probe.onload = () => {
      if (this.doc.layers.includes(layer)) {
        replayOps(layer);
        this.bus.emit('doc:changed', this.doc);
      }
    };
    probe.src = src;
    this.commit('paste', { coalesce: false });
    this.bus.emit('layer:selected', layer.id);
    return { ok: true, id: layer.id, w: clip.w, h: clip.h };
  }

  // ---------- bulk flags: lock or hide every layer at once ----------
  setAllLayersFlag(flag, value) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    if (!['locked', 'visible'].includes(flag)) return { ok: false, reason: 'badFlag' };
    let changed = 0;
    for (const layer of this.doc.layers) {
      const next = value === true;
      if (!!layer[flag] !== next) { layer[flag] = next; changed += 1; }
    }
    if (!changed) return { ok: true, changed: 0 };
    this.commit(`all-${flag}`, { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, changed };
  }

  // ---------- fit a layer to the canvas ----------
  // cover: fills the canvas (crops nothing, but the edges may run past it)
  // contain: the whole layer fits inside the canvas
  fitLayerToCanvas(mode = 'cover', id = null) {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    const docW = this.doc.width, docH = this.doc.height;
    if (!layer.w || !layer.h) return { ok: false, reason: 'noPixels' };
    const sx = docW / layer.w;
    const sy = docH / layer.h;
    const scale = mode === 'contain' ? Math.min(sx, sy) : Math.max(sx, sy);
    const rounded = Math.round(scale * 1000) / 1000;
    layer.scaleX = rounded;
    layer.scaleY = rounded;
    layer.x = Math.round((docW - layer.w) / 2);
    layer.y = Math.round((docH - layer.h) / 2);
    this.commit(`fit-${mode}`, { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, mode, scale: rounded, w: layer.w, h: layer.h, drawnW: Math.round(layer.w * rounded), drawnH: Math.round(layer.h * rounded) };
  }

  // ---------- trim a raster layer to what is actually drawn ----------
  // Imported PNGs often carry a big transparent margin; this crops the layer to the ink and
  // moves it so the ink stays exactly where it was. Effects stay live (they are not baked).
  trimLayerToContent(id = null) {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.type !== 'raster') return { ok: false, reason: 'rasterOnly' };
    if (!layer.canvas || typeof layer.canvas.getContext !== 'function') replayOps(layer);
    const src = layer.canvas;
    if (!src || typeof src.getContext !== 'function') return { ok: false, reason: 'noPixels' };
    const w = src.width, h = src.height;
    const ctx = src.getContext('2d');
    let data;
    try { data = ctx.getImageData(0, 0, w, h).data; } catch { return { ok: false, reason: 'noPixels' }; }
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] > 2) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0 || maxY < 0) return { ok: false, reason: 'noPixels' };
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (bw === w && bh === h) return { ok: true, changed: false, w, h };
    const out = makeCanvas(bw, bh);
    out.getContext('2d').drawImage(src, minX, minY, bw, bh, 0, 0, bw, bh);
    const croppedSrc = out.toDataURL('image/png');
    layer.ops = [{ type: 'image', src: croppedSrc, x: 0, y: 0, w: bw, h: bh }];
    layer.x = Math.round(layer.x + minX);
    layer.y = Math.round(layer.y + minY);
    layer.w = bw;
    layer.h = bh;
    replayOps(layer);
    // The cropped PNG decodes asynchronously; repaint when it is ready.
    const probe = new Image();
    probe.onload = () => {
      if (this.doc && this.doc.layers.includes(layer)) { replayOps(layer); this.bus.emit('doc:changed', this.doc); }
    };
    probe.src = croppedSrc;
    this.commit('trim-to-content', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, changed: true, w: bw, h: bh, from: { w, h } };
  }

  // ---------- rasterize: bake a text/shape/path layer into pixels ----------
  // What you see is what stays: the layer keeps its position, size, effects, blend and opacity,
  // but it becomes a raster layer with an image op instead of live text or live geometry.
  rasterizeLayer(id = null) {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer) return { ok: false, reason: 'noLayer' };
    if (layer.type === 'raster') return { ok: false, reason: 'alreadyRaster' };
    if (layer.type === 'video') return { ok: false, reason: 'videoLayer' };
    const bitmap = layerBitmap(layer);
    if (!bitmap || typeof bitmap.getContext !== 'function') return { ok: false, reason: 'noPixels' };
    const pad = bitmap._effectsPad || 0;
    const w = Math.max(1, Math.round(layer.w));
    const h = Math.max(1, Math.round(layer.h));
    const out = makeCanvas(w, h);
    const ctx = out.getContext('2d');
    // layerBitmap already carries effects and filters; draw it boxed the way drawLayer would.
    ctx.drawImage(bitmap, -pad, -pad, w + pad * 2, h + pad * 2);
    const src = out.toDataURL('image/png');
    const index = this.doc.layers.findIndex((l) => l.id === layer.id);
    // Remove the source first so the copy keeps its own name instead of becoming "name 2".
    const keepName = layer.name;
    removeLayer(this.doc, layer.id);
    const next = createRasterLayer(this.doc, { name: uniqueName(this.doc, keepName), w, h });
    next.x = layer.x;
    next.y = layer.y;
    next.rotation = layer.rotation || 0;
    next.scaleX = layer.scaleX ?? 1;
    next.scaleY = layer.scaleY ?? 1;
    next.visible = layer.visible !== false;
    next.locked = layer.locked === true;
    next.opacity = layer.opacity ?? 1;
    next.blend = layer.blend || 'normal';
    next.group = layer.group || null;
    // The pixels already contain the effects, so the raster layer must not apply them twice.
    next.effects = defaultEffects();
    next.ops = [{ type: 'image', src, x: 0, y: 0, w, h }];
    replayOps(next);
    // The PNG decodes asynchronously: repaint as soon as it is ready, or the layer stays blank.
    const probe = new Image();
    probe.onload = () => {
      if (this.doc && this.doc.layers.includes(next)) { replayOps(next); this.bus.emit('doc:changed', this.doc); }
    };
    probe.src = src;
    addLayer(this.doc, next, index < 0 ? null : index);
    this.commit('rasterize', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    this.bus.emit('layer:selected', next.id);
    return { ok: true, id: next.id, w, h, from: layer.type };
  }

  // Which layer is actually under this document point? Top of the stack first, and the answer
  // has to have pixels there — a bounding box alone picks a transparent corner.
  layerAtPoint(pt, opts = {}) {
    if (!this.doc || !pt) return null;
    let start = this.doc.layers.length - 1;
    if (opts.belowId) {
      // Deep select: ignore this layer and everything above it.
      const at = this.doc.layers.findIndex((l) => l.id === opts.belowId);
      if (at < 0) return null;
      start = at - 1;
    }
    for (let i = start; i >= 0; i -= 1) {
      const layer = this.doc.layers[i];
      if (layer.visible === false || layer.groupHidden) continue;
      const b = layerBounds(layer);
      const corners = (b && b.corners) || [];
      if (corners.length >= 4) {
        const xs = corners.map((p) => p.x), ys = corners.map((p) => p.y);
        if (pt.x < Math.min(...xs) || pt.x > Math.max(...xs) || pt.y < Math.min(...ys) || pt.y > Math.max(...ys)) continue;
      }
      const bmp = layerBitmap(layer);
      if (!bmp || typeof bmp.getContext !== 'function') continue;
      const pad = bmp._effectsPad || 0;
      // The bitmap is the layer box (plus effect padding); map the point into it.
      const sx = bmp.width / (layer.w + pad * 2 || 1);
      const sy = bmp.height / (layer.h + pad * 2 || 1);
      const lx = Math.round((pt.x - layer.x + pad) * sx);
      const ly = Math.round((pt.y - layer.y + pad) * sy);
      if (lx < 0 || ly < 0 || lx >= bmp.width || ly >= bmp.height) continue;
      try {
        const alpha = bmp.getContext('2d').getImageData(lx, ly, 1, 1).data[3];
        if (alpha > 8) return layer;
      } catch { /* unreadable pixels: fall through to the next layer */ }
    }
    return null;
  }

  // ---------- layer style clipboard: effects, blend, opacity, filters, adjustments ----------
  // Designers reuse a look far more often than they reuse a layer. This copies only the style,
  // never the content, the geometry or the text.
  static STYLE_FIELDS = ['effects', 'blend', 'opacity', 'adjust', 'filters'];

  layerStyleOf(id = null) {
    const layer = id ? findLayer(this.doc, id) : this.active;
    if (!layer) return null;
    const style = {};
    for (const key of Store.STYLE_FIELDS) {
      if (layer[key] !== undefined) style[key] = JSON.parse(JSON.stringify(layer[key]));
    }
    return { ...style, from: layer.type };
  }

  copyLayerStyle(id = null) {
    const style = this.layerStyleOf(id);
    if (!style) return { ok: false, reason: 'noLayer' };
    this.layerStyleClipboard = style;
    try { localStorage.setItem('pixexls.layerStyle', JSON.stringify(style)); } catch (_) { /* memory only */ }
    return { ok: true, fields: Object.keys(style).filter((k) => k !== 'from') };
  }

  readLayerStyle() {
    if (this.layerStyleClipboard) return this.layerStyleClipboard;
    try {
      const raw = localStorage.getItem('pixexls.layerStyle');
      if (raw) this.layerStyleClipboard = JSON.parse(raw);
    } catch (_) { /* unreadable counts as empty */ }
    return this.layerStyleClipboard || null;
  }

  pasteLayerStyle(ids = null) {
    const style = this.readLayerStyle();
    if (!style) return { ok: false, reason: 'emptyClipboard' };
    const targets = ids && ids.length ? ids : (this.selectedLayerIds && this.selectedLayerIds.length ? this.selectedLayerIds : [this.doc.activeLayerId]);
    let applied = 0;
    for (const id of targets) {
      const layer = findLayer(this.doc, id);
      if (!layer) continue;
      for (const key of Store.STYLE_FIELDS) {
        if (style[key] === undefined) continue;
        layer[key] = JSON.parse(JSON.stringify(style[key]));
      }
      applied += 1;
    }
    if (!applied) return { ok: false, reason: 'noLayer' };
    this.commit('paste-layer-style', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, count: applied };
  }

  // ---------- layer clipboard: move layers between pages and between projects ----------
  // The pixel clipboard above stays inside one page; this one carries whole layers, so a logo
  // drawn on page 1 can be pasted on page 4 or into another project. Kept in localStorage so
  // it survives a reload and a project switch.
  copyLayersToClipboard(ids = null) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const picked = ids && ids.length ? ids : (this.selectedLayerIds && this.selectedLayerIds.length ? this.selectedLayerIds : [this.doc.activeLayerId]);
    const payload = exportLayers(this.doc, picked);
    if (!payload) return { ok: false, reason: 'noLayer' };
    this.layerClipboard = payload;
    try { localStorage.setItem('pixexls.layerClipboard', JSON.stringify(payload)); } catch (_) { /* private mode: memory only */ }
    this.bus.emit('layers:copied', { count: payload.layers.length });
    return { ok: true, count: payload.layers.length };
  }

  readLayerClipboard() {
    if (this.layerClipboard) return this.layerClipboard;
    try {
      const raw = localStorage.getItem('pixexls.layerClipboard');
      if (raw) this.layerClipboard = JSON.parse(raw);
    } catch (_) { /* unreadable payload counts as empty */ }
    return this.layerClipboard || null;
  }

  pasteLayers() {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const payload = this.readLayerClipboard();
    if (!payload) return { ok: false, reason: 'emptyClipboard' };
    const created = importLayers(this.doc, payload);
    if (!created.length) return { ok: false, reason: 'emptyClipboard' };
    this.commit('paste-layers', { coalesce: false });
    this.bus.emit('layer:selected', created[created.length - 1].id);
    return { ok: true, count: created.length, ids: created.map((l) => l.id) };
  }

  // Paste the layer clipboard straight into another page without leaving the current one.
  pasteLayersIntoPage(index) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const payload = this.readLayerClipboard();
    if (!payload) return { ok: false, reason: 'emptyClipboard' };
    const pages = this.ensurePages();
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= pages.length) return { ok: false, reason: 'noPage' };
    this.snapshotActivePage();
    const target = pages[i];
    target.layers = target.layers || [];
    target.groups = target.groups || [];
    const before = target.layers.length;
    const created = importLayers(target, payload);
    if (!created.length) return { ok: false, reason: 'emptyClipboard' };
    this.commit('paste-layers-page', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, count: created.length, page: i, before, after: target.layers.length, samePage: i === (this.doc.activePage || 0) };
  }

  // ---------- selection ↔ path (req. vector workflows) ----------
  // Turn the current selection into a real, editable vector path layer.
  selectionToPath() {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const sel = this.selection;
    let pts = [];
    if (sel.active && Array.isArray(sel.points) && sel.points.length >= 3 && sel.mode !== 'rect') {
      pts = sel.points.map((p) => ({ x: p.x, y: p.y }));
    } else if (sel.active && sel.bounds) {
      const b = sel.bounds;
      pts = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
    } else if (sel.active && sel.mode === 'all') {
      pts = [{ x: 0, y: 0 }, { x: this.doc.width, y: 0 }, { x: this.doc.width, y: this.doc.height }, { x: 0, y: this.doc.height }];
    }
    if (pts.length < 3) return { ok: false, reason: 'noSelection' };
    const layer = this.addLayer('path', {
      name: 'مسار من التحديد',
      nodes: pts.map((p) => makeNode(p.x, p.y)),
      closed: true,
      strokeWidth: 2,
      fillEnabled: false
    });
    this.commit('selection-to-path');
    return { ok: true, layer, nodes: pts.length };
  }

  // Turn a vector path layer into a real selection (ants + bounds).
  pathToSelection(layerId = null) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const id = layerId || this.doc.activeLayerId;
    const layer = this.doc.layers.find((l) => l.id === id && l.type === 'path');
    if (!layer) return { ok: false, reason: 'noPath' };
    const nodes = layer.nodes || [];
    if (nodes.length < 3) return { ok: false, reason: 'pathTooFewNodes' };
    const path = new Path2D();
    path.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i += 1) path.lineTo(nodes[i].x, nodes[i].y);
    path.closePath();
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    const sel = this.selection;
    sel.path = path;
    sel.active = true;
    sel.mode = 'path';
    sel.points = nodes.map((n) => ({ x: n.x, y: n.y }));
    sel.bounds = {
      x: Math.min(...xs), y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys)
    };
    sel.rev += 1;
    this.bus.emit('selection:changed');
    return { ok: true, nodes: nodes.length };
  }

  // Crop the whole document down to the current selection.
  cropToSelection() {
    // Crop used to shift every point of every op *in place*. The history entry from before the
    // crop shares those arrays, so undo restored the old size with the drawing shifted out of
    // view (1080x1080 came back with 6,056 painted pixels instead of 597,710). Keep a faithful
    // copy of the pre-crop document and give it to the history slot undo lands on.
    let preCrop = null;
    try { preCrop = JSON.parse(JSON.stringify(this.doc, (k, v) => (k === 'canvas' ? undefined : v))); } catch { preCrop = null; }
    const b = this.selection.bounds;
    if (!this.selection.active || !b) return { ok: false, reason: 'noSelectionCrop' };
    const x0 = Math.max(0, Math.floor(b.x));
    const y0 = Math.max(0, Math.floor(b.y));
    const x1 = Math.min(this.doc.width, Math.ceil(b.x + b.w));
    const y1 = Math.min(this.doc.height, Math.ceil(b.y + b.h));
    const w = x1 - x0, h = y1 - y0;
    if (w < 16 || h < 16) return { ok: false, reason: 'selectionTooSmall' };
    this.doc.width = w;
    this.doc.height = h;
    for (const layer of this.doc.layers) {
      // Break the shared references first, then shift the copies.
      if (Array.isArray(layer.ops)) {
        layer.ops = layer.ops.map((op) => {
          const copy = { ...op };
          if (Array.isArray(op.points)) copy.points = op.points.map((pt) => ({ ...pt }));
          return copy;
        });
      }
      if (Array.isArray(layer.nodes)) layer.nodes = layer.nodes.map((node) => ({ ...node }));
      layer.x = Math.round(layer.x - x0);
      layer.y = Math.round(layer.y - y0);
      if (layer.type === 'raster') {
        layer.w = w;
        layer.h = h;
        layer.canvas = null;
        layer.rev = (layer.rev || 0) + 1;
        layer._adjKey = '';
        layer._filterKey = '';
        layer._maskKey = '';
        if (layer.mask) layer.mask.rev = (layer.mask.rev || 0) + 1;
        for (const op of layer.ops || []) {
          if (Array.isArray(op.points)) {
            for (const pt of op.points) { pt.x -= x0; pt.y -= y0; }
          }
          if (op.type === 'image') { op.x -= x0; op.y -= y0; }
        }
        replayOps(layer);
      } else if (layer.type === 'path') {
        layer.w = w;
        layer.h = h;
        for (const node of layer.nodes || []) { node.x -= x0; node.y -= y0; }
      }
    }
    this.selection.clear();
    this.commit('crop');
    // The entry undo returns to must be the document as it was, pixels and all.
    if (preCrop && this.history && Array.isArray(this.history.stack)) {
      const i = this.history.index;
      if (i > 0) this.history.stack[i - 1] = preCrop;
      else {
        this.history.stack.unshift(preCrop);
        this.history.labels.unshift('pre-crop');
        this.history.times.unshift(Date.now());
        this.history.index = 1;
      }
    }
    this.bus.emit('doc:loaded', this.doc);
    return { ok: true, width: w, height: h };
  }

  selectAll() {
    if (!this.doc) return;
    this.selection.selectAll(this.doc);
    this.bus.emit('selection:changed');
  }

  deselect() {
    this.selection.clear();
    this.bus.emit('selection:changed');
  }

  // ---------- timeline frames (req. 77: real frames, no video export) ----------
  frames() {
    if (!this.doc) return [];
    if (!Array.isArray(this.doc.frames)) this.doc.frames = [];
    return this.doc.frames;
  }

  snapshotForFrame() {
    const snap = modelDoc(this.doc);
    delete snap.frames;
    return snap;
  }

  addFrame() {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const frames = this.frames();
    const snap = frames.length ? this.snapshotForFrame() : this.snapshotForFrame();
    frames.push({ id: makeId('frame'), name: `إطار ${frames.length + 1}`, duration: 200, snap });
    this.activeFrame = frames.length - 1;
    this.commit('frame-add', { coalesce: false });
    return { ok: true, index: frames.length - 1 };
  }

  duplicateFrame(index) {
    const frames = this.frames();
    const src = frames[index];
    if (!src) return { ok: false, reason: 'noFrame' };
    frames.splice(index + 1, 0, { id: makeId('frame'), name: `${src.name} نسخة`, duration: src.duration || 200, snap: JSON.parse(JSON.stringify(src.snap)) });
    this.activeFrame = index + 1;
    this.commit('frame-duplicate', { coalesce: false });
    return { ok: true, index: index + 1 };
  }

  // Rename a frame so the strip reads like a storyboard, not "frame 1, 2, 3".
  renameFrame(index, name) {
    const frame = this.frames()[Number(index)];
    if (!frame) return { ok: false, reason: 'noFrame' };
    const clean = String(name ?? '').trim().slice(0, 40);
    if (!clean) return { ok: false, reason: 'emptyName' };
    frame.name = clean;
    this.commit('frame-rename', { coalesce: false });
    return { ok: true, name: clean };
  }

  // How long this frame stays on screen in the exported video.
  // ---------- soundtrack ----------
  // ---------- soundtrack tracks ----------
  audioTracks() {
    if (!this.doc) return [];
    if (!Array.isArray(this.doc.audioTracks)) {
      this.doc.audioTracks = this.doc.audio && this.doc.audio.src ? [this.doc.audio] : [];
    }
    return this.doc.audioTracks;
  }

  _syncAudioMirror() {
    const first = this.audioTracks()[0];
    this.doc.audio = first ? { ...first } : null;
  }

  addAudioTrack(audio) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    if (!audio || typeof audio.src !== 'string' || !audio.src.startsWith('data:audio/')) {
      return { ok: false, reason: 'notAudio' };
    }
    const tracks = this.audioTracks();
    if (tracks.length >= 4) return { ok: false, reason: 'tooManyTracks' };
    tracks.push({
      id: `track-${Date.now()}-${tracks.length}`,
      src: audio.src,
      name: String(audio.name || 'audio').slice(0, 80),
      type: String(audio.type || 'audio/mpeg'),
      volume: Math.max(0, Math.min(1, Number(audio.volume ?? 1))),
      duration: Math.max(0, Number(audio.duration) || 0),
      trimStart: 0,
      trimEnd: null,
      fadeIn: 0,
      fadeOut: 0,
      offsetMs: 0
    });
    this._syncAudioMirror();
    this.commit('audio-add', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, tracks: tracks.length };
  }

  removeAudioTrack(id) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const tracks = this.audioTracks();
    const at = tracks.findIndex((t) => t.id === id);
    if (at < 0) return { ok: false, reason: 'noTrack' };
    tracks.splice(at, 1);
    this._syncAudioMirror();
    this.commit('audio-remove', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, tracks: tracks.length };
  }

  setAudio(audio) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    if (!audio || typeof audio.src !== 'string' || !audio.src.startsWith('data:audio/')) {
      return { ok: false, reason: 'notAudio' };
    }
    this.doc.audio = {
      src: audio.src,
      name: String(audio.name || 'audio').slice(0, 80),
      type: String(audio.type || 'audio/mpeg'),
      volume: Math.max(0, Math.min(1, Number(audio.volume ?? 1))),
      duration: Math.max(0, Number(audio.duration) || 0),
      trimStart: Math.max(0, Number(audio.trimStart) || 0),
      trimEnd: audio.trimEnd == null ? null : Math.max(0, Number(audio.trimEnd) || 0),
      fadeIn: Math.max(0, Number(audio.fadeIn) || 0),
      fadeOut: Math.max(0, Number(audio.fadeOut) || 0)
    };
    // setAudio owns the first track: replace it (or create it).
    const tracks = this.audioTracks();
    if (tracks.length) tracks[0] = { ...this.doc.audio, id: tracks[0].id || 'track-1' };
    else tracks.push({ ...this.doc.audio, id: 'track-1' });
    this._syncAudioMirror();
    this.commit('audio-set', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true };
  }

  clearAudio() {
    if (!this.doc || (!this.doc.audio && !(this.doc.audioTracks || []).length)) return { ok: false, reason: 'noAudio' };
    this.doc.audio = null;
    this.doc.audioTracks = [];
    this.commit('audio-clear', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true };
  }

  // Non-destructive audio edits: the file stays as it is, the export honours these.
  // Colour grading across the whole timeline: the same adjustment on every frame,
  // which is what "video effects" means when each frame is a document.
  // A look on the whole clip: the same one-tap grade, applied to every frame and to what is
  // on the canvas now. Only the non-destructive adjust/filter fields are touched.
  applyLookToAllFrames(id) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const look = findLook(id);
    if (!look) return { ok: false, reason: 'unknownLook' };
    let touched = 0;
    const put = (layer) => {
      if (!layer || typeof layer !== 'object') return;
      layer.adjust = { ...EMPTY_ADJUST, ...(layer.adjust || {}), ...look.adjust };
      layer.filters = { ...defaultFilters(), ...(layer.filters || {}), ...look.filters };
      touched += 1;
    };
    const frames = this.frames();
    for (const frame of frames) for (const layer of (frame.snap?.layers || [])) put(layer);
    for (const layer of this.doc.layers) put(layer);
    this.commit('look-all-frames', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, id: look.id, frames: frames.length, layers: touched };
  }

  applyAdjustToAllFrames(patch = {}) {
    if (!this.doc) return { ok: false, reason: 'noDoc' };
    const frames = this.frames();
    const clean = {};
    for (const key of ['brightness', 'contrast', 'saturation', 'hue']) {
      if (patch[key] != null && Number.isFinite(Number(patch[key]))) clean[key] = Math.max(-100, Math.min(100, Number(patch[key])));
    }
    if (!Object.keys(clean).length) return { ok: false, reason: 'noAdjust' };
    let touched = 0;
    for (const frame of frames) {
      for (const layer of (frame.snap?.layers || [])) {
        if (!layer || typeof layer !== 'object') continue;
        layer.adjust = { ...(layer.adjust || {}), ...clean };
        touched += 1;
      }
    }
    for (const layer of this.doc.layers) {
      layer.adjust = { ...(layer.adjust || {}), ...clean };
    }
    this.commit('adjust-all-frames', { coalesce: false });
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, frames: frames.length, layers: touched };
  }

  setAudioEdits(edits = {}, trackId = null) {
    if (!this.doc) return { ok: false, reason: 'noAudio' };
    const tracks = this.audioTracks();
    const a = trackId ? tracks.find((t) => t.id === trackId) : tracks[0];
    if (!a) return { ok: false, reason: 'noAudio' };
    const total = Number(a.duration) || 0;
    const next = { ...a };
    if ('trimStart' in edits) next.trimStart = Math.max(0, Math.min(total || Infinity, Number(edits.trimStart) || 0));
    if ('trimEnd' in edits) next.trimEnd = edits.trimEnd == null ? null : Math.max(0, Math.min(total || Infinity, Number(edits.trimEnd) || 0));
    if ('offsetMs' in edits) next.offsetMs = Math.max(0, Math.min(10000, Number(edits.offsetMs) || 0));
    if ('fadeIn' in edits) next.fadeIn = Math.max(0, Number(edits.fadeIn) || 0);
    if ('fadeOut' in edits) next.fadeOut = Math.max(0, Number(edits.fadeOut) || 0);
    const end = next.trimEnd == null ? (total || Infinity) : next.trimEnd;
    if (end <= next.trimStart) return { ok: false, reason: 'emptyRange' };
    if (total && end - next.trimStart < 50) return { ok: false, reason: 'tooShort' };
    const span = total ? end - next.trimStart : 0;
    if (span) {
      next.fadeIn = Math.min(next.fadeIn, span);
      next.fadeOut = Math.min(next.fadeOut, span);
    }
    const at = tracks.indexOf(a);
    if (at >= 0) tracks[at] = next;
    this._syncAudioMirror();
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, audio: next };
  }

  setAudioVolume(v, trackId = null) {
    if (!this.doc) return { ok: false, reason: 'noAudio' };
    const tracks = this.audioTracks();
    const a = trackId ? tracks.find((t) => t.id === trackId) : tracks[0];
    if (!a) return { ok: false, reason: 'noAudio' };
    a.volume = Math.max(0, Math.min(1, Number(v)));
    this._syncAudioMirror();
    this.bus.emit('doc:changed', this.doc);
    return { ok: true, volume: a.volume };
  }

  setFrameDuration(index, ms) {
    const frame = this.frames()[Number(index)];
    if (!frame) return { ok: false, reason: 'noFrame' };
    const value = Math.max(50, Math.min(5000, Math.round(Number(ms) || 200)));
    frame.duration = value;
    this.commit('frame-duration', { coalesce: false });
    return { ok: true, duration: value };
  }

  // Move a frame one step earlier (-1) or later (+1) in the strip.
  moveFrame(index, delta) {
    const frames = this.frames();
    const from = Number(index);
    const to = from + Number(delta);
    if (!frames[from]) return { ok: false, reason: 'noFrame' };
    if (to < 0 || to >= frames.length) return { ok: false, reason: 'frameEdge' };
    const [moved] = frames.splice(from, 1);
    frames.splice(to, 0, moved);
    if (this.activeFrame === from) this.activeFrame = to;
    else if (this.activeFrame === to) this.activeFrame = from;
    this.commit('frame-move', { coalesce: false });
    return { ok: true, index: to };
  }

  deleteFrame(index) {
    const frames = this.frames();
    if (!frames[index]) return { ok: false, reason: 'noFrame' };
    if (frames.length === 1) return { ok: false, reason: 'lastFrame' };
    frames.splice(index, 1);
    this.activeFrame = Math.max(0, Math.min(index, frames.length - 1));
    this.commit('frame-delete', { coalesce: false });
    return { ok: true };
  }

  // Apply a frame's saved state to the document (frames list is kept).
  applyFrame(index) {
    const frames = this.frames();
    const frame = frames[index];
    if (!frame) return { ok: false, reason: 'noFrame' };
    const keepFrames = frames;
    const keepId = this.doc.id;
    // Keys belong to the layer, not to one frame's state: carry them across the switch, or a
    // moving layer would stop moving the moment the user picks another frame.
    const carry = new Map();
    for (const l of (this.doc?.layers || [])) {
      if (Array.isArray(l.keys) && l.keys.length) carry.set(l.id, l.keys.map((k) => ({ ...k })));
    }
    const next = validateDocument(JSON.parse(JSON.stringify(frame.snap)));
    next.id = keepId;
    next.frames = keepFrames;
    for (const l of next.layers) {
      const kept = carry.get(l.id);
      if (kept) l.keys = kept;
    }
    this.doc = next;
    for (const layer of this.doc.layers) if (layer.type === 'raster') replayOps(layer);
    this.selection.clear();
    this.activeFrame = index;
    this.bus.emit('doc:loaded', this.doc);
    this.bus.emit('doc:changed', this.doc);
    this.autosave.schedule(this.doc);
    return { ok: true, index };
  }

  // Tween between two frames: interpolate the properties the user picked and
  // insert the in-between frames (real keyframes, not just geometry).
  tweenFrames(fromIndex, toIndex, steps = 4, easing = 'linear', props = null) {
    const frames = this.frames();
    const a = frames[fromIndex];
    const b = frames[toIndex];
    if (!a || !b) return { ok: false, reason: 'noFrame' };
    const n = Math.max(1, Math.min(12, Number(steps) || 4));
    const { chosen } = keysFor(props);
    const made = [];
    for (let step = 1; step <= n; step += 1) {
      const snap = interpolateFrames(a.snap, b.snap, step / (n + 1), easing, chosen);
      made.push({ id: makeId('frame'), name: `انتقال ${step}`, snap });
    }
    frames.splice(fromIndex + 1, 0, ...made);
    this.activeFrame = fromIndex + 1;
    this.commit('frame-tween', { coalesce: false });
    return { ok: true, added: made.length, props: chosen };
  }

  // Save the current document state into the frame you are standing on.
  saveCurrentFrame() {
    const frames = this.frames();
    const i = this.activeFrame ?? 0;
    // On a document with no frames yet, "Save state" is the first frame — returning noFrame there
    // threw the person's first state away and left every later export one frame short.
    if (!frames[i]) {
      frames.push({ id: makeId('frame'), name: 'إطار 1', duration: 200, snap: this.snapshotForFrame() });
      this.activeFrame = frames.length - 1;
      this.commit('frame-add', { coalesce: false });
      return { ok: true, created: true, index: frames.length - 1 };
    }
    frames[i].snap = this.snapshotForFrame();
    this.commit('frame-save', { coalesce: false });
    return { ok: true };
  }

  // ---------- projects ----------
  async saveProject() {
    if (!this.doc) return null;
    try {
      const rec = await storage.save(this.doc);
      this.saveState = 'saved';
      this.bus.emit('save:status', 'saved');
      return rec;
    } catch (err) {
      // A failed save is said out loud and queued, not swallowed: the retry engine runs it again by
      // itself when the app says the device is usable again (req. 347).
      this.saveState = 'error';
      this.bus.emit('save:status', 'error');
      try {
        const net = await import('../engines/net-state.js');
        net.retryOnReconnect('save-project', () => this.saveProject());
      } catch { /* the retry engine is a bonus, never the reason a save fails */ }
      return null;
    }
  }

  async listProjects() { return storage.list(); }

  async openProject(id) {
    const doc = await storage.load(id);
    if (!doc) return false;
    this.setDocument(doc);
    // The file came from an older build and was upgraded on the way in (req. 142/271): say so, so the
    // user knows why a very old project may look slightly different.
    if (doc.migration) this.bus.emit('toast', doc.migration.tooNew ? 'fileFromNewer' : 'fileUpgraded');
    // Now that a different document is open, clips it does not use can go.
    await this.sweepOrphanVideoAssets();
    return true;
  }

  async deleteProject(id) {
    await storage.remove(id);
    // Its clips are now referenced by nothing; the sweep clears them instead of leaving megabytes.
    await this.sweepOrphanVideoAssets();
    return true;
  }

  // ---------- version history ----------
  async createVersion(label = '') {
    if (!this.doc) return null;
    return versions.save(this.doc, label);
  }

  async listVersions() { return versions.list(); }

  // Read a saved version without switching the document to it — the compare panel needs the old
  // picture while the live document stays exactly as it is.
  async readVersion(id) { return versions.load(id); }

  async restoreVersion(id) {
    const doc = await versions.load(id);
    if (!doc) return false;
    this.setDocument(doc);
    this.autosave.schedule(this.doc);
    return true;
  }

  async deleteVersion(id) { return versions.remove(id); }

  duplicateCurrent(name) {
    const copy = duplicateDocument(this.doc, name);
    this.setDocument(copy);
    return copy;
  }

  // ---------- export ----------
  async exportPagesZip(quality = 0.92, opts = {}) {
    const { exportPagesZip } = await import('../engines/export-engine.js');
    const result = await exportPagesZip(this.doc, quality, opts);
    downloadBlob(result.blob, result.fileName);
    return result;
  }

  async exportTo(format, quality = 0.92, opts = {}) {
    this._lastExportBlank = false;
    this._lastExportLowContrast = false;
    let result;
    if (format === 'psd') result = await exportPsd(this.doc, { compressed: !!(opts && opts.psdCompressed) });
    else if (format === 'svg') result = await exportSvg(this.doc);
    else if (format === 'pdf') result = await exportPdf(this.doc, quality, opts);
    else if (format === 'pdf-text') result = await exportVectorPdf(this.doc, quality, opts);
    else result = await exportImage(this.doc, format, quality, opts);
    // The rule for every format, not just video: an empty render is not an export, and the person is
    // told why instead of getting a valid file with nothing in it.
    if (result && result.ok === false && result.reason === 'emptyRender') {
      const err = new Error('emptyRender');
      err.reason = 'emptyRender';
      throw err;
    }
    // A blank design is a legitimate thing to export — say so, don't block it.
    try {
      const { documentIsBlank } = await import('../engines/export-engine.js');
      if (documentIsBlank(this.doc)) { result.blank = true; this._lastExportBlank = true; }
    } catch { /* the probe is a warning, never a blocker */ }
    // A file the person cannot see in is nearly as bad as an empty one: white text flattened onto
    // white. Same rule — say it, don't block it. JPEG has no alpha, so it is always flattened.
    if (!result.blank) {
      try {
        const { exportContrastRisk } = await import('../engines/export-engine.js');
        const keepsAlpha = !!opts.transparent && !['jpg', 'jpeg'].includes(format);
        const risk = exportContrastRisk(this.doc, { transparent: keepsAlpha });
        if (risk.risk) { result.lowContrast = true; result.contrastFraction = risk.fraction; this._lastExportLowContrast = true; }
      } catch { /* the probe is a warning, never a blocker */ }
    }
    downloadBlob(result.blob, result.fileName);
    return result.fileName;
  }

  thumbnail() { return thumbnail(this.doc, 80); }

  docSummary() {
    return {
      name: this.doc.name,
      width: this.doc.width,
      height: this.doc.height,
      layers: this.doc.layers.length,
      history: this.history.depth,
      id: this.doc.id
    };
  }
}
