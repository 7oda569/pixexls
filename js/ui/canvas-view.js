// CanvasView — the interactive surface: pointer input, view transform and the render loop.
// It owns no document data; every change goes back through the Store.
import { renderDocument, layerBounds } from '../engines/render-engine.js';
import { computeSnap, drawGuides } from '../engines/guides-engine.js';
import { zoneBands } from '../engines/safe-zones.js';
import { drawSegment, replayOps, drawDab, snapshotCanvas } from '../engines/paint-engine.js';
import { ensureCanvas, cloneCanvas } from '../engines/canvas-factory.js';
import { renderMask, hasMask } from '../engines/mask-engine.js';
import { nodeHitTest } from '../engines/path-engine.js';
import { docHasAnimatedScene } from '../engines/scene3d-layer.js';
import { docHasAnimatedLayers } from '../engines/keyframe-engine.js';

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;

export class CanvasView {
  constructor({ store, bus, stage, wrap, viewCanvas, overlayCanvas }) {
    this.store = store;
    this.bus = bus;
    this.stage = stage;
    this.wrap = wrap;
    this.view = viewCanvas;
    this.overlay = overlayCanvas;
    this.vctx = viewCanvas.getContext('2d');
    this.octx = overlayCanvas.getContext('2d');
    this.pointers = new Map();
    this.liveOp = null;
    this.liveLayer = null;
    this.shapeDraft = null;
    this.moveDraft = null;
    this.collapseOnUp = false;
    this.gesture = null;
    this.frame = 0;
    this.antsPhase = 0;

    // Rulers: numbers along the top and left edge, and dragging out of one drops a guide.
    this.rulerH = document.getElementById('ruler-h');
    this.rulerV = document.getElementById('ruler-v');
    const startFromRuler = (axis) => (e) => {
      e.preventDefault();
      if (!this.store.doc) return;
      const pt = this.toDoc(e.clientX, e.clientY);
      const guide = this.store.addGuide(axis, axis === 'x' ? pt.x : pt.y);
      if (!guide) return;
      this.guideDrag = { id: guide.id, axis, moved: false };
      this.stage.style.cursor = axis === 'x' ? 'ew-resize' : 'ns-resize';
      this._guideUp = (ev) => this.finishGuideDrag(ev.clientX, ev.clientY);
      window.addEventListener('pointerup', this._guideUp, { once: true });
      this.requestRender();
    };
    this.rulerH?.addEventListener('pointerdown', startFromRuler('y'));
    this.rulerV?.addEventListener('pointerdown', startFromRuler('x'));

    stage.addEventListener('pointerdown', (e) => this.onDown(e));
    stage.addEventListener('pointermove', (e) => this.onMove(e));
    stage.addEventListener('pointerup', (e) => this.onUp(e));
    stage.addEventListener('pointercancel', (e) => this.onUp(e));
    // A lift the stage never hears (finger released outside the canvas, capture lost when the pointer
    // left the window) used to leave the stroke as a live preview that the next touch threw away — the
    // line was visible while dragging and gone on release. Finish the stroke from the window instead.
    stage.addEventListener('lostpointercapture', (e) => { if (this.pointers.has(e.pointerId)) this.onUp(e); });
    window.addEventListener('pointerup', (e) => { if (this.pointers.has(e.pointerId)) this.onUp(e); }, true);
    window.addEventListener('pointercancel', (e) => { if (this.pointers.has(e.pointerId)) this.onUp(e); }, true);
    stage.addEventListener('pointerleave', () => {
      if (!this.pointerDoc) return;
      this.pointerDoc = null;
      this.drawRulers();
    });
    stage.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    stage.addEventListener('gesturestart', (e) => e.preventDefault());

    bus.on('doc:changed', () => this.requestRender());
    bus.on('doc:loaded', (doc) => this.setDocument(doc));
    bus.on('selection:changed', () => this.requestRender());
    bus.on('tool:changed', () => this.requestRender());
    bus.on('grid:changed', () => this.requestRender());
    bus.on('rulers:changed', () => this.requestRender());
    bus.on('safe-zone:changed', () => this.requestRender());
    bus.on('layer:selected', () => this.requestRender());
    window.addEventListener('resize', () => { if (this.store.view.fit) this.fit(); else { this.ensureVisible(); this.applyTransform(); } this.requestRender(); });
    window.addEventListener('orientationchange', () => setTimeout(() => this.ensureVisible(), 250));
    // Opening or creating a document on a phone must land on something visible, not on a corner.
    this.bus.on('doc:loaded', () => setTimeout(() => this.ensureVisible(), 60));
  }

  setDocument(doc) {
    this.view.width = doc.width;
    this.view.height = doc.height;
    this.overlay.width = doc.width;
    this.overlay.height = doc.height;
    this.wrap.style.width = `${doc.width}px`;
    this.wrap.style.height = `${doc.height}px`;
    this.fit();
    this.requestRender();
  }

  // Keep the design reachable on a small screen: if the canvas no longer fits the stage (a phone
  // in portrait, an orientation change, a document opened at another size), fit it; if it is only
  // panned away, pull it back so a corner is always on screen.
  ensureVisible() {
    const doc = this.store.doc;
    if (!doc || !this.stage) return;
    const rect = this.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const v = this.store.view;
    const w = doc.width * v.zoom;
    const h = doc.height * v.zoom;
    if (w > rect.width - 4 || h > rect.height - 4) { this.fit(); return; }
    const margin = 80;
    let changed = false;
    if (v.panX > rect.width - margin) { v.panX = rect.width - margin; changed = true; }
    if (v.panX + w < margin) { v.panX = margin - w; changed = true; }
    if (v.panY > rect.height - margin) { v.panY = rect.height - margin; changed = true; }
    if (v.panY + h < margin) { v.panY = margin - h; changed = true; }
    if (changed) { this.applyTransform(); this.bus.emit('view:changed', v); }
  }

  fit() {
    const doc = this.store.doc;
    if (!doc) return;
    const rect = this.stage.getBoundingClientRect();
    const pad = 22;
    const zoom = Math.min((rect.width - pad) / doc.width, (rect.height - pad) / doc.height);
    this.store.view.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    this.store.view.panX = (rect.width - doc.width * this.store.view.zoom) / 2;
    this.store.view.panY = (rect.height - doc.height * this.store.view.zoom) / 2;
    this.store.view.fit = true;
    this.applyTransform();
    this.bus.emit('view:changed', this.store.view);
  }

  applyTransform() {
    const { zoom, panX, panY } = this.store.view;
    this.wrap.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    // The rulers live in stage space, so panning or zooming has to repaint them; without this the
    // numbers stayed on the old transform until the next unrelated redraw.
    this.requestRender();
  }

  zoomAt(factor, clientX = null, clientY = null) {
    const doc = this.store.doc;
    if (!doc) return;
    const rect = this.stage.getBoundingClientRect();
    const cx = clientX === null ? rect.width / 2 : clientX - rect.left;
    const cy = clientY === null ? rect.height / 2 : clientY - rect.top;
    const before = this.store.view;
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, before.zoom * factor));
    const ratio = next / before.zoom;
    before.panX = cx - (cx - before.panX) * ratio;
    before.panY = cy - (cy - before.panY) * ratio;
    before.zoom = next;
    before.fit = false;
    this.applyTransform();
    this.bus.emit('view:changed', before);
  }

  onWheel(e) {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 2) return;
    e.preventDefault();
    this.zoomAt(e.deltaY < 0 ? 1.1 : 0.9, e.clientX, e.clientY);
  }

  // ---------- coordinates ----------
  toDoc(clientX, clientY) {
    const rect = this.wrap.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / this.store.view.zoom,
      y: (clientY - rect.top) / this.store.view.zoom
    };
  }

  // ---------- pointer handling ----------
  onDown(e) {
    // Buttons and fields inside the stage keep their own clicks: capturing the
    // pointer here would retarget their click event to the stage.
    if (e.target.closest?.('button, input, select, textarea, a, label, .zoom-bar, .doc-badge')) return;
    try { this.stage.setPointerCapture?.(e.pointerId); } catch { /* synthetic or already-released pointer */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.abortSinglePointer();
      const [a, b] = [...this.pointers.values()];
      this.gesture = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        zoom: this.store.view.zoom,
        panX: this.store.view.panX,
        panY: this.store.view.panY
      };
      return;
    }
    if (this.pointers.size > 2) return;

    const store = this.store;
    const doc = store.doc;
    if (!doc) return;
    const pt = this.toDoc(e.clientX, e.clientY);
    const tool = store.tool;

    // A guide is grabbable with the move tool: within 6 screen px of the line.
    if (tool === 'move' && Array.isArray(doc.guides) && doc.guides.length) {
      const tol = 6 / this.store.view.zoom;
      let hit = null, best = tol;
      for (const g of doc.guides) {
        const d = g.axis === 'x' ? Math.abs(pt.x - g.pos) : Math.abs(pt.y - g.pos);
        if (d <= best) { best = d; hit = g; }
      }
      if (hit) {
        this.guideDrag = { id: hit.id, axis: hit.axis, moved: false };
        this.stage.style.cursor = hit.axis === 'x' ? 'ew-resize' : 'ns-resize';
        // The release can land outside the stage (that is how a guide gets deleted), so the end of
        // the drag is also watched on the window. Without this the drag stayed stuck and the next
        // gesture was swallowed.
        this._guideUp = (ev) => this.finishGuideDrag(ev.clientX, ev.clientY);
        window.addEventListener('pointerup', this._guideUp, { once: true });
        return;
      }
    }

    if (tool === 'persp') {
      const persp = store.persp;
      if (!persp) return;
      const tol = 26 / this.store.view.zoom;
      let nearest = -1, best = tol;
      persp.quad.forEach((p, i) => {
        const d = Math.hypot(p.x - pt.x, p.y - pt.y);
        if (d < best) { best = d; nearest = i; }
      });
      if (nearest >= 0) this.perspDrag = nearest;
      return;
    }

    if (tool === 'pen') {
      const layer = store.activePath();
      const nodes = layer ? layer.nodes : [];
      const tol = 18 / this.store.view.zoom;
      if (layer && nodes.length >= 2 && Math.hypot(nodes[0].x - pt.x, nodes[0].y - pt.y) <= tol) {
        store.closePath();
        store.setTool('move');
        this.requestRender();
        return;
      }
      const res = store.addPathNode(pt);
      this.penDrag = { id: res.layer.id, index: res.index };
      this.requestRender();
      return;
    }

    if (tool === 'wand') {
      store.removeBackground({ mode: 'seed', seed: pt }).then((res) => {
        this.bus.emit('toast', res.ok ? 'bgDone' : (res.reason || 'bgNothing'));
        this.requestRender();
      });
      return;
    }

    if (tool === 'brush' || tool === 'eraser') {
      let layer = store.active;
      if (!layer) { this.bus.emit('toast', 'noLayer'); return; }
      if (layer.locked) { this.bus.emit('toast', 'lockedLayer'); return; }
      // Painting into the mask instead of the pixels.
      if (store.maskEditing && layer.mask && layer.mask.enabled) {
        const cfg = tool === 'brush' ? store.toolSettings.brush : store.toolSettings.eraser;
        const op = {
          type: 'brush',
          color: tool === 'eraser' ? 'hide' : 'show',
          size: cfg.size,
          hardness: cfg.hardness,
          opacity: cfg.opacity,
          points: [{ x: pt.x, y: pt.y }]
        };
        layer.mask.ops.push(op);
        layer.mask.rev = (layer.mask.rev || 0) + 1;
        layer._maskLive = true;
        renderMask(layer);
        this.maskOp = op;
        this.maskLayer = layer;
        this.requestRender();
        return;
      }
      // "Pick a tool first" was the wrong story here: the tool is fine, the layer is a shape or text.
      // Instead of refusing (which threw the stroke away), add a picture layer above and paint there.
      // "Pick a tool first" was the wrong story here: the tool is fine, the layer is a shape or text.
      // Refusing threw the stroke away, so a picture layer is added above and the stroke lands there.
      if (layer.type !== 'raster') {
        // No commit here: the stroke's own commit covers the new layer too, so one undo takes both back.
        const made = store.addLayer('raster', { commit: false });
        const target = (made && (made.id ? made : store.doc.layers.find((l) => l.id === made))) || store.active;
        this.bus.emit('toast', 'paintNeedsRaster');
        if (!target || target.type !== 'raster') return;
        layer = target;
      }
      const cfg = tool === 'brush' ? store.toolSettings.brush : store.toolSettings.eraser;
      this.liveLayer = layer;
      this.liveOp = {
        type: tool === 'brush' ? 'brush' : 'eraser',
        color: cfg.color,
        size: cfg.size,
        hardness: cfg.hardness,
        opacity: cfg.opacity,
        // A real brush head travels with the stroke, so replay paints the same tip (req. 101).
        head: cfg.head || 'round',
        points: [{ x: pt.x, y: pt.y }]
      };
      ensureCanvas(layer);
      const ctx = layer.canvas.getContext('2d');
      drawSegment(ctx, this.liveOp, pt, { x: pt.x + 0.01, y: pt.y }, store.selection.path);
      this.requestRender();
      return;
    }

    if (tool === 'clone') {
      let layer = store.active;
      if (!layer) { this.bus.emit('toast', 'noLayer'); return; }
      if (layer.locked) { this.bus.emit('toast', 'lockedLayer'); return; }
      // "Pick a tool first" was the wrong story here: the tool is fine, the layer is a shape or text.
      // Instead of refusing (which threw the stroke away), add a picture layer above and paint there.
      if (layer.type !== 'raster') {
        // No commit here: the stroke's own commit covers the new layer too, so one undo takes both back.
        const made = store.addLayer('raster', { commit: false });
        const target = (made && (made.id ? made : store.doc.layers.find((l) => l.id === made))) || store.active;
        this.bus.emit('toast', 'paintNeedsRaster');
        if (!target || target.type !== 'raster') return;
        layer = target;
      }
      const cfg = store.toolSettings.clone;
      if (store.clonePickSource) {
        store.setCloneSource(pt.x, pt.y);
        this.bus.emit('toast', 'cloneSourceSet');
        this.requestRender();
        return;
      }
      if (cfg.mode === 'clone' && (cfg.srcX === null || cfg.srcY === null)) {
        store.pickCloneSource();
        this.bus.emit('toast', 'clonePickSource');
        return;
      }
      this.liveLayer = layer;
      // rebuild the layer from its ops first, so the source pixels are the model's,
      // not whatever the last painted frame happened to show
      ensureCanvas(layer);
      replayOps(layer);
      this.liveSnapshot = snapshotCanvas(layer.canvas);
      this.liveOp = cfg.mode === 'heal'
        ? { type: 'heal', size: cfg.size, hardness: cfg.hardness, opacity: cfg.opacity, points: [{ x: pt.x, y: pt.y }] }
        : {
          type: 'clone',
          size: cfg.size,
          hardness: cfg.hardness,
          opacity: cfg.opacity,
          offsetX: cfg.srcX - pt.x,
          offsetY: cfg.srcY - pt.y,
          points: [{ x: pt.x, y: pt.y }]
        };
      const ctx = layer.canvas.getContext('2d');
      drawDab(ctx, this.liveOp, this.liveSnapshot, pt.x, pt.y);
      this.requestRender();
      return;
    }

    if (tool === 'select-rect' || tool === 'lasso') {
      store.selection.begin(tool === 'select-rect' ? 'rect' : 'lasso', pt, store.selectCombine || 'new');
      this.requestRender();
      return;
    }

    if (tool === 'shape') {
      this.shapeDraft = { start: pt, current: pt };
      this.requestRender();
      return;
    }

    if (tool === 'text') {
      this.textTap = pt;
      return;
    }

    if (tool === 'eyedropper') {
      this.pickColor(pt);
      return;
    }

    if (tool === 'move') {
      // Clicking picks what is actually under the cursor, the way every editor does. The active
      // layer is only dragged when the click landed on it (or on nothing).
      // Alt picks the layer underneath the active one (deep select); shift adds or removes
      // a layer from the multi-selection instead of replacing it.
      const hit = store.layerAtPoint(pt, e.altKey ? { belowId: store.doc.activeLayerId } : {});
      if (hit && e.shiftKey) {
        store.setMultiSelectMode(true);
        store.toggleLayerSelection(hit.id);
        this.bus.emit('layer:selected', hit.id);
        this.requestRender();
        return;
      }
      // A plain press collapses a multi-selection, but only on release: pressing inside the
      // selection and dragging has to move the whole thing.
      this.collapseOnUp = store.multiSelectMode && !e.shiftKey && !e.altKey;
      if (hit && hit.id !== store.doc.activeLayerId) {
        store.setActiveLayer(hit.id);
        this.bus.emit('layer:selected', hit.id);
        this.requestRender();
      }
      let layer = store.active;
      if (!layer) { this.bus.emit('toast', 'noLayer'); return; }
      if (layer.locked) { this.bus.emit('toast', 'lockedLayer'); return; }
      if (layer.type === 'path') {
        const hit = nodeHitTest(layer, pt, 18 / this.store.view.zoom);
        if (hit) {
          this.nodeDrag = { id: layer.id, index: hit.index, handle: hit.handle };
          // snapshot BEFORE the drag so one undo returns the node to where it was
          store.commit('path-node-pick', { coalesce: false });
          return;
        }
      }
      const ids = store.selectionIds();
      const startPositions = ids
        .map((id) => store.doc.layers.find((l) => l.id === id))
        .filter((l) => l && !l.locked)
        .map((l) => ({ id: l.id, x: l.x, y: l.y }));
      this.moveDraft = { start: pt, x: layer.x, y: layer.y, id: layer.id, startPositions };
      return;
    }

    if (tool === 'hand') {
      this.panDraft = { x: e.clientX, y: e.clientY, panX: store.view.panX, panY: store.view.panY };
    }
  }

  finishGuideDrag(clientX, clientY) {
    const drag = this.guideDrag;
    if (!drag) return;
    this.guideDrag = null;
    this.stage.style.cursor = '';
    if (this._guideUp) {
      window.removeEventListener('pointerup', this._guideUp);
      this._guideUp = null;
    }
    const pt = this.toDoc(clientX, clientY);
    // Dropping a guide outside the artwork removes it, like a ruler drag back to the ruler.
    const outside = pt.x < -8 || pt.y < -8
      || pt.x > this.store.doc.width + 8 || pt.y > this.store.doc.height + 8;
    if (outside) {
      this.store.removeGuide(drag.id);
      this.bus.emit('toast', 'اتشال الدليل');
    }
    this.requestRender();
  }

  onMove(e) {
    // Rulers follow the pointer: a marker shows the exact document coordinate under the cursor.
    // Only the two ruler canvases repaint here, not the artwork.
    const doc = this.store.doc;
    if (doc && this.store.rulers !== false) {
      const p = this.toDoc(e.clientX, e.clientY);
      if (!this.pointerDoc || Math.round(p.x) !== Math.round(this.pointerDoc.x) || Math.round(p.y) !== Math.round(this.pointerDoc.y)) {
        this.pointerDoc = p;
        this.drawRulers();
      }
    }
    if (this.guideDrag) {
      const store = this.store;
      const pt = this.toDoc(e.clientX, e.clientY);
      const raw = this.guideDrag.axis === 'x' ? pt.x : pt.y;
      store.moveGuide(this.guideDrag.id, raw);
      this.guideDrag.moved = true;
      this.requestRender();
      return;
    }
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 2 && this.gesture) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const view = this.store.view;
      const ratio = dist / this.gesture.dist;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.gesture.zoom * ratio));
      const k = nextZoom / this.gesture.zoom;
      view.zoom = nextZoom;
      view.panX = mid.x - this.stage.getBoundingClientRect().left - ((this.gesture.mid.x - this.stage.getBoundingClientRect().left) - this.gesture.panX) * k;
      view.panY = mid.y - this.stage.getBoundingClientRect().top - ((this.gesture.mid.y - this.stage.getBoundingClientRect().top) - this.gesture.panY) * k;
      view.fit = false;
      this.applyTransform();
      this.bus.emit('view:changed', view);
      return;
    }

    const store = this.store;
    const pt = this.toDoc(e.clientX, e.clientY);

    if (this.guideDrag) {
      this.finishGuideDrag(e.clientX, e.clientY);
      return;
    }

    if (this.maskOp && this.maskLayer) {
      const pts = this.maskOp.points;
      const last = pts[pts.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) return;
      pts.push({ x: pt.x, y: pt.y });
      const canvas = this.maskLayer._maskCanvas;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.globalCompositeOperation = this.maskOp.color === 'hide' ? 'destination-out' : 'source-over';
        ctx.globalAlpha = this.maskOp.opacity;
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, this.maskOp.size);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const blur = (1 - this.maskOp.hardness) * this.maskOp.size * 0.3;
        if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur.toFixed(2)}px)`;
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.restore();
      }
      this.maskLayer.mask.rev = (this.maskLayer.mask.rev || 0) + 1;
      this.requestRender();
      return;
    }

    if (this.liveOp && this.liveLayer) {
      const pts = this.liveOp.points;
      const last = pts[pts.length - 1];
      const isDab = this.liveOp.type === 'clone' || this.liveOp.type === 'heal';
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < (isDab ? 2 : 1.2)) return;
      pts.push({ x: pt.x, y: pt.y });
      const ctx = ensureCanvas(this.liveLayer).getContext('2d');
      if (isDab) {
        const step = Math.max(2, this.liveOp.size * 0.2);
        const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
        const n = Math.max(1, Math.ceil(dist / step));
        for (let k = 1; k <= n; k += 1) {
          drawDab(ctx, this.liveOp, this.liveSnapshot, last.x + ((pt.x - last.x) * k) / n, last.y + ((pt.y - last.y) * k) / n);
        }
      } else {
        drawSegment(ctx, this.liveOp, last, { x: pt.x, y: pt.y }, store.selection.path);
      }
      this.requestRender();
      return;
    }

    if (store.selection.active) {
      store.selection.update(pt);
      this.requestRender();
      return;
    }

    if (this.perspDrag !== null && this.perspDrag !== undefined) {
      store.movePerspCorner(this.perspDrag, pt);
      this.requestRender();
      return;
    }

    if (this.penDrag) {
      const layer = store.doc.layers.find((l) => l.id === this.penDrag.id);
      const node = layer?.nodes?.[this.penDrag.index];
      if (node) {
        node.outX = Math.round(pt.x - node.x);
        node.outY = Math.round(pt.y - node.y);
        node.inX = -node.outX;
        node.inY = -node.outY;
        store.commit('path-handle', { coalesce: true });
      }
      this.requestRender();
      return;
    }

    if (this.nodeDrag) {
      const layer = store.doc.layers.find((l) => l.id === this.nodeDrag.id);
      const node = layer?.nodes?.[this.nodeDrag.index];
      if (node) {
        if (this.nodeDrag.handle === 'node') {
          node.x = Math.round(pt.x);
          node.y = Math.round(pt.y);
        } else if (this.nodeDrag.handle === 'out') {
          node.outX = Math.round(pt.x - node.x);
          node.outY = Math.round(pt.y - node.y);
          if (node.smooth) { node.inX = -node.outX; node.inY = -node.outY; }
        } else {
          node.inX = Math.round(pt.x - node.x);
          node.inY = Math.round(pt.y - node.y);
          if (node.smooth) { node.outX = -node.inX; node.outY = -node.inY; }
        }
        store.commit('path-node-move', { coalesce: true });
      }
      this.requestRender();
      return;
    }

    if (this.shapeDraft) {
      this.shapeDraft.current = pt;
      this.requestRender();
      return;
    }

    if (this.moveDraft) {
      const dx = pt.x - this.moveDraft.start.x;
      const dy = pt.y - this.moveDraft.start.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.collapseOnUp = false;
      const group = this.moveDraft.startPositions || [];
      // The threshold is in SCREEN pixels and converted to document units: at 30% zoom a 6px document
      // threshold is 1.8px under the finger, which never triggers on a phone.
      const zoom = Math.max(0.05, Number(store.view && store.view.zoom) || 1);
      const snapThreshold = Math.max(6, Math.round(10 / zoom));
      if (group.length > 1) {
        // Several layers move together: the group's box snaps, and every layer takes the same delta.
        let gx1 = Infinity, gy1 = Infinity, gx2 = -Infinity, gy2 = -Infinity;
        for (const start of group) {
          gx1 = Math.min(gx1, start.x); gy1 = Math.min(gy1, start.y);
          gx2 = Math.max(gx2, start.x + (start.w || 0)); gy2 = Math.max(gy2, start.y + (start.h || 0));
        }
        const wantBox = { x: gx1 + dx, y: gy1 + dy, w: Math.max(1, gx2 - gx1), h: Math.max(1, gy2 - gy1) };
        const snap = store.guides && !(store.grid && store.grid.snap)
          ? computeSnap(store.doc, wantBox, { excludeIds: group.map((g) => g.id), threshold: snapThreshold, zone: store.safeZone })
          : null;
        const adx = snap ? snap.x - wantBox.x : 0;
        const ady = snap ? snap.y - wantBox.y : 0;
        for (const start of group) {
          const layer = store.doc.layers.find((l) => l.id === start.id);
          if (!layer) continue;
          layer.x = start.x + dx + adx;
          layer.y = start.y + dy + ady;
        }
        this.guides = snap ? snap.guides : [];
      } else {
        const layer = store.doc.layers.find((l) => l.id === this.moveDraft.id);
        if (!layer) return;
        const want = { x: store.snapValue(this.moveDraft.x + dx), y: store.snapValue(this.moveDraft.y + dy), w: layer.w, h: layer.h };
        // Grid snapping wins when it is on; otherwise the smart guides line the layer up with
        // everything else on the canvas and draw the line they snapped to.
        const snap = store.guides && !(store.grid && store.grid.snap)
          ? computeSnap(store.doc, want, { excludeIds: [layer.id], threshold: snapThreshold, zone: store.safeZone })
          : null;
        layer.x = snap ? snap.x : want.x;
        layer.y = snap ? snap.y : want.y;
        this.guides = snap ? snap.guides : [];
      }
      this.bus.emit('doc:changed', store.doc);
      this.requestRender();
      return;
    }

    if (this.panDraft) {
      store.view.panX = this.panDraft.panX + (e.clientX - this.panDraft.x);
      store.view.panY = this.panDraft.panY + (e.clientY - this.panDraft.y);
      store.view.fit = false;
      this.applyTransform();
      this.bus.emit('view:changed', store.view);
    }
  }

  onUp(e) {
    const hadPointer = this.pointers.delete(e.pointerId);
    if (!hadPointer) return;
    if (this.gesture && this.pointers.size < 2) { this.gesture = null; return; }
    if (this.pointers.size > 0) return;

    const store = this.store;
    const pt = this.toDoc(e.clientX, e.clientY);

    if (this.maskOp && this.maskLayer) {
      const layer = this.maskLayer;
      this.maskOp = null;
      this.maskLayer = null;
      layer._maskLive = false;
      layer._maskKey = '';
      store.commit('mask-paint');
      this.requestRender();
      return;
    }

    if (this.liveOp && this.liveLayer) {
      const op = this.liveOp;
      const layer = this.liveLayer;
      const isDab = op.type === 'clone' || op.type === 'heal';
      this.liveOp = null;
      this.liveLayer = null;
      this.liveSnapshot = null;
      if (op.points.length) {
        layer.ops.push(op);
        layer.rev = (layer.rev || 0) + 1;
        store.commit(isDab ? (op.type === 'clone' ? 'clone-stamp' : 'spot-heal') : 'paint');
      }
      this.requestRender();
      return;
    }

    if (store.selection.active) {
      const ok = store.selection.finish();
      if (ok) store.bus.emit('selection:changed');
      this.requestRender();
      return;
    }

    if (this.perspDrag !== null && this.perspDrag !== undefined) {
      this.perspDrag = null;
      return;
    }

    if (this.penDrag) {
      this.penDrag = null;
      store.commit('path-node');
      this.requestRender();
      return;
    }

    if (this.nodeDrag) {
      // the moves already committed (coalesced); a second commit here would make
      // the first undo a no-op, so the drag ends without pushing again.
      this.nodeDrag = null;
      this.requestRender();
      return;
    }

    if (this.shapeDraft) {
      const draft = this.shapeDraft;
      this.shapeDraft = null;
      const w = Math.abs(draft.current.x - draft.start.x);
      const h = Math.abs(draft.current.y - draft.start.y);
      const cfg = store.toolSettings.shape;
      const layer = store.addLayer('shape', {
        ...cfg,
        x: Math.round(Math.min(draft.start.x, draft.current.x)),
        y: Math.round(Math.min(draft.start.y, draft.current.y)),
        w: Math.max(4, Math.round(w)),
        h: Math.max(4, Math.round(h))
      });
      if (layer) store.bus.emit('toast', 'layerAdded');
      this.requestRender();
      return;
    }

    if (this.textTap) {
      const tap = this.textTap;
      this.textTap = null;
      const cfg = store.toolSettings.text;
      const layer = store.addLayer('text', { ...cfg, x: Math.round(tap.x), y: Math.round(tap.y) });
      if (layer) {
        layer.x = Math.round(Math.min(store.doc.width - layer.w, Math.max(0, tap.x - layer.w / 2)));
        layer.y = Math.round(Math.min(store.doc.height - layer.h, Math.max(0, tap.y - layer.h / 2)));
        store.commit('text-place');
        store.bus.emit('text:edit', layer.id);
      }
      this.requestRender();
      return;
    }

    if (this.moveDraft) {
      this.moveDraft = null;
      this.guides = [];
      store.commit('move-layer');
      if (this.collapseOnUp) store.setMultiSelectMode(false);
      this.collapseOnUp = false;
      this.requestRender();
      return;
    }

    if (this.panDraft) this.panDraft = null;
  }

  abortSinglePointer() {
    if (this.liveOp && this.liveLayer) {
      this.liveLayer.ops.push(this.liveOp);
      this.liveLayer.rev = (this.liveLayer.rev || 0) + 1;
      this.liveOp = null;
      this.liveLayer = null;
      this.store.commit('paint');
    }
    this.shapeDraft = null;
    this.moveDraft = null;
    this.guides = [];
    this.panDraft = null;
    if (this.store.selection.active && !this.store.selection.path) this.store.selection.clear();
  }

  pickColor(pt) {
    const x = Math.max(0, Math.min(this.view.width - 1, Math.round(pt.x)));
    const y = Math.max(0, Math.min(this.view.height - 1, Math.round(pt.y)));
    try {
      const data = this.vctx.getImageData(x, y, 1, 1).data;
      const hex = `#${[data[0], data[1], data[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      this.bus.emit('color:picked', { hex, alpha: data[3] / 255, empty: data[3] === 0 });
    } catch (err) {
      console.error(err);
    }
  }

  // ---------- rendering ----------
  requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  render() {
    const doc = this.store.doc;
    if (!doc) return;
    if (this.view.width !== doc.width || this.view.height !== doc.height) {
      this.view.width = doc.width;
      this.view.height = doc.height;
      this.overlay.width = doc.width;
      this.overlay.height = doc.height;
    }
    renderDocument(doc, this.vctx, { scale: 1, timeMs: this.sceneTime || 0 });
    this.renderOverlay();
    this.drawRulers();
    this.tickAnimatedScene();
  }

  // A live 3D layer has to move on the canvas too, not only in the panel and the export. The
  // clock only runs while such a layer exists, and it is capped at ~24fps so a small machine
  // is not asked to render WebGL 60 times a second.
  tickAnimatedScene() {
    const moving = () => docHasAnimatedScene(this.store.doc) || docHasAnimatedLayers(this.store.doc);
    if (this.sceneTicking || !moving()) return;
    this.sceneTicking = true;
    let last = 0;
    const step = (now) => {
      if (!moving()) { this.sceneTicking = false; return; }
      if (!last) last = now;
      const dt = Math.min(120, now - last);
      if (dt >= 40) {
        last = now;
        this.sceneTime = (this.sceneTime || 0) + dt;
        renderDocument(this.store.doc, this.vctx, { scale: 1, timeMs: this.sceneTime });
        this.renderOverlay();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Tick spacing that keeps labels readable at any zoom.
  rulerStep(zoom) {
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
    for (const s of steps) if (s * zoom >= 64) return s;
    return 5000;
  }

  drawRulers() {
    const h = this.rulerH, v = this.rulerV;
    if (!h || !v) return;
    const show = this.store.rulers !== false;
    h.classList.toggle('hidden', !show);
    v.classList.toggle('hidden', !show);
    const doc = this.store.doc;
    if (!show || !doc) return;
    const wr = this.wrap.getBoundingClientRect();
    const zoom = this.store.view.zoom;

    const dpr = window.devicePixelRatio || 1;
    const step = this.rulerStep(zoom);
    const label = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));
    const paint = (cv, horizontal) => {
      // Size and offset come from the canvas's own rect: the stage and the ruler are not always the
      // same width (the layout can inset one), and sizing from the stage stretched the scale.
      const cr = cv.getBoundingClientRect();
      const w = cr.width;
      const hgt = cr.height;
      const off = (horizontal ? wr.left - cr.left : wr.top - cr.top);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hgt * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(hgt * dpr);
      }
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      ctx.fillStyle = '#141110';
      ctx.fillRect(0, 0, w, hgt);
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.font = '9px system-ui, sans-serif';
      ctx.lineWidth = 1;
      const len = horizontal ? w : hgt;
      const offset = off;
      const first = Math.floor((-offset / zoom) / step) * step;
      const last = Math.ceil(((len - offset) / zoom) / step) * step + step;
      for (let d = first; d <= last; d += step) {
        const p = Math.round(offset + d * zoom) + 0.5;
        if (p < -20 || p > len + 20) continue;
        ctx.beginPath();
        if (horizontal) { ctx.moveTo(p, hgt - 6); ctx.lineTo(p, hgt); } else { ctx.moveTo(w - 6, p); ctx.lineTo(w, p); }
        ctx.stroke();
        if (horizontal) ctx.fillText(label(d), p + 2, 9);
        else {
          ctx.save();
          ctx.translate(9, p + 2);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(label(d), 0, 0);
          ctx.restore();
        }
      }
      // Ticks where the user's guides are, so a guide is findable even when it is off screen.
      ctx.fillStyle = '#ff4d8d';
      for (const g of (doc.guides || [])) {
        const value = horizontal ? (g.axis === 'x' ? g.pos : null) : (g.axis === 'y' ? g.pos : null);
        if (value == null) continue;
        const p = Math.round(offset + value * zoom);
        if (horizontal) ctx.fillRect(p - 1, hgt - 5, 3, 5);
        else ctx.fillRect(w - 5, p - 1, 5, 3);
      }
      // Pointer marker: where the cursor is right now, in document pixels.
      if (this.pointerDoc) {
        const value = horizontal ? this.pointerDoc.x : this.pointerDoc.y;
        const p = Math.round(offset + value * zoom) + 0.5;
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.beginPath();
        if (horizontal) { ctx.moveTo(p, 0); ctx.lineTo(p, hgt); } else { ctx.moveTo(0, p); ctx.lineTo(w, p); }
        ctx.stroke();
      }
      // where the document sits, so it is obvious what part of the ruler is the artwork
      const start = Math.round(offset) + 0.5;
      const end = Math.round(offset + (horizontal ? doc.width : doc.height) * zoom) + 0.5;
      ctx.strokeStyle = 'rgba(232,180,100,.75)';
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(start, 0); ctx.lineTo(start, hgt); ctx.moveTo(end, 0); ctx.lineTo(end, hgt); }
      else { ctx.moveTo(0, start); ctx.lineTo(w, start); ctx.moveTo(0, end); ctx.lineTo(w, end); }
      ctx.stroke();
    };
    paint(h, true);
    paint(v, false);
  }

  renderOverlay() {
    const ctx = this.octx;
    const doc = this.store.doc;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const zoom = this.store.view.zoom;
    if (this.store.grid && this.store.grid.on && this.store.grid.size > 0) {
      // the grid lives on the overlay only, so exports never show it
      const step = this.store.grid.size;
      ctx.save();
      ctx.strokeStyle = 'rgba(232,180,100,0.35)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      for (let x = step; x < doc.width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, doc.height); }
      for (let y = step; y < doc.height; y += step) { ctx.moveTo(0, y); ctx.lineTo(doc.width, y); }
      ctx.stroke();
      ctx.restore();
    }
    if (this.guides && this.guides.length) drawGuides(ctx, this.guides, doc, zoom);
    // Standing guides stay on the canvas: they are the lines the user placed, not a drag hint.
    // Platform safe zones: translucent bands on the overlay only, so exports stay clean.
    if (this.store.safeZone) {
      const bands = zoneBands(this.store.safeZone, doc);
      if (bands.length) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,77,141,.16)';
        ctx.strokeStyle = 'rgba(255,77,141,.55)';
        ctx.lineWidth = 2 / zoom;
        ctx.setLineDash([8 / zoom, 6 / zoom]);
        for (const band of bands) {
          const x = band.x || 0;
          const y = band.y || 0;
          const w = band.w || doc.width;
          const h = band.h || doc.height;
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
        }
        ctx.restore();
      }
    }
    if (doc.guides && doc.guides.length) {
      drawGuides(ctx, doc.guides.map((g) => ({ axis: g.axis, value: g.pos })), doc, zoom);
    }
    if (this.store.selection.active || this.store.selection.points.length) {
      this.antsPhase = (this.antsPhase + 1) % 20;
      this.store.selection.drawOverlay(ctx, zoom);
    }
    if (this.shapeDraft) {
      const { start, current } = this.shapeDraft;
      ctx.save();
      ctx.strokeStyle = '#e8b464';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeRect(Math.min(start.x, current.x), Math.min(start.y, current.y),
        Math.abs(current.x - start.x), Math.abs(current.y - start.y));
      ctx.restore();
    }
    if (this.store.persp) {
      const quad = this.store.persp.quad;
      ctx.save();
      ctx.strokeStyle = '#7bbf6a';
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(quad[i].x, quad[i].y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#7bbf6a';
      for (const p of quad) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 / zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const tool = this.store.tool;
    const layer = this.store.active;
    if (layer && layer.type === 'path' && (tool === 'pen' || tool === 'move')) {
      ctx.save();
      ctx.strokeStyle = '#e8b464';
      ctx.lineWidth = 1 / zoom;
      for (const node of layer.nodes) {
        if (node.outX || node.outY || node.inX || node.inY) {
          ctx.beginPath();
          ctx.moveTo(node.x + node.inX, node.y + node.inY);
          ctx.lineTo(node.x, node.y);
          ctx.lineTo(node.x + node.outX, node.y + node.outY);
          ctx.stroke();
          ctx.fillStyle = '#e8b464';
          ctx.beginPath();
          ctx.arc(node.x + node.outX, node.y + node.outY, 4 / zoom, 0, Math.PI * 2);
          ctx.arc(node.x + node.inX, node.y + node.inY, 4 / zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f4efe8';
        ctx.strokeStyle = '#231a10';
        const s = 7 / zoom;
        ctx.beginPath();
        ctx.rect(node.x - s / 2, node.y - s / 2, s, s);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e8b464';
      }
      ctx.restore();
    }
    // The rest of a multi-selection: thin dashed boxes, no handles, so you can see what a
    // drag is about to move without confusing them with the active layer.
    const others = (this.store.selectedLayerIds || [])
      .map((id) => this.store.doc?.layers?.find((l) => l.id === id))
      .filter((l) => l && l.id !== (layer && layer.id));
    if (others.length) {
      ctx.save();
      ctx.strokeStyle = '#e8b464';
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      for (const other of others) {
        const { corners } = layerBounds(other);
        if (!corners || corners.length < 4) continue;
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (layer && (tool === 'move' || tool === 'transform')) {
      const { corners } = layerBounds(layer);
      ctx.save();
      ctx.strokeStyle = '#e8b464';
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#e8b464';
      const s = 7 / zoom;
      for (const c of corners) ctx.fillRect(c.x - s / 2, c.y - s / 2, s, s);
      ctx.restore();
    }
  }
}
