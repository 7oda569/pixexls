// Big preview — the animation, full screen, without the editor around it.
// This is the surface the designer decides "do I export this?" on, so it paints the same frames
// the exporter paints: the frame's own snapshot with the live keys and 3D motion carried onto it,
// sampled on a clock instead of stepping the editor's frame list.
import { renderDocument } from '../engines/render-engine.js';
import { validateDocument } from '../engines/document-engine.js';
import { carryLayerMotion } from '../engines/keyframe-engine.js';
import { getLang } from '../core/i18n.js';

const L = (ar, en) => (getLang() === 'ar' ? ar : en);

export class Preview {
  constructor(store) {
    this.store = store;
    this.root = null;
    this.canvas = null;
    this.ctx = null;
    this.raf = null;
    this.playing = true;
    this.loop = true;
    this.t0 = 0;
    this.timeMs = 0;
    this.lastPaint = 0;
    this.prepared = null;
    this.preparedIndex = -1;
    this.onKey = this.onKey.bind(this);
    this.openedAt = 0;
  }

  timelineMs() {
    return this.store.frames().reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0);
  }

  // Which timeline frame holds this moment, and where inside it we are.
  frameAt(ms) {
    const frames = this.store.frames();
    let acc = 0;
    for (let i = 0; i < frames.length; i++) {
      const d = Math.max(20, Number(frames[i].duration) || 200);
      if (ms < acc + d || i === frames.length - 1) return { index: i, frame: frames[i], start: acc };
      acc += d;
    }
    return { index: 0, frame: frames[0], start: 0 };
  }

  async prepare(index) {
    if (this.preparedIndex === index && this.prepared) return this.prepared;
    const { frame } = this.frameAt(this.frameStart(index));
    let doc = null;
    try {
      doc = validateDocument(JSON.parse(JSON.stringify(frame.snap)));
      carryLayerMotion(this.store.doc.layers, doc);
      // Only a document with a 3D layer needs the three.js bundle, and only when previewing it.
      if ((doc.layers || []).some((l) => l.type === 'scene3d' || l.scene)) {
        const { preloadSceneImages } = await import('../engines/scene3d-layer.js');
        await preloadSceneImages(doc.layers || []);
      }
    } catch { doc = null; }
    this.prepared = doc;
    this.preparedIndex = index;
    return doc;
  }

  frameStart(index) {
    const frames = this.store.frames();
    let acc = 0;
    for (let i = 0; i < index && i < frames.length; i++) acc += Math.max(20, Number(frames[i].duration) || 200);
    return acc;
  }

  open() {
    if (this.root) return;
    const doc = this.store.doc;
    const root = document.createElement('div');
    root.id = 'big-preview';
    root.innerHTML = `
      <div class="bp-stage"><canvas id="bp-canvas"></canvas>${(doc.layers || []).filter((l) => l && l.visible !== false).length <= 1 ? `<div class="bp-empty">${L('التصميم فاضي — مفيش غير الخلفية. اقفل المعاينة وابدأ ارسم.', 'The design is empty — nothing but the background. Close the preview and start drawing.')}</div>` : ''}</div>
      <div class="bp-bar">
        <button class="chip" id="bp-play">${L('إيقاف مؤقت', 'Pause')}</button>
        <button class="chip" id="bp-loop" aria-pressed="true">${L('تكرار', 'Loop')}</button>
        <span class="bp-time" id="bp-time">0.00s</span>
        <span class="bp-note">${doc.width}×${doc.height} · ${this.store.frames().length} ${L('إطار', 'frames')}</span>
        <button class="chip" id="bp-close">${L('إغلاق', 'Close')} ✕</button>
      </div>`;
    document.body.appendChild(root);
    this.root = root;
    this.openedAt = performance.now();
    this.canvas = root.querySelector('#bp-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    this.bind();
    this.playing = true;
    this.t0 = performance.now();
    this.timeMs = 0;
    this.tick(this.t0);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.root) return;
    const doc = this.store.doc;
    const pad = 24;
    const availW = Math.max(80, window.innerWidth - pad * 2);
    const availH = Math.max(80, window.innerHeight - 96);
    const s = Math.min(availW / doc.width, availH / doc.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(doc.width * s);
    const h = Math.round(doc.height * s);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scale = (w / doc.width) * dpr;
    this.preparedIndex = -1;
    this.paint(true);
  }

  bind() {
    this.root.querySelector('#bp-close').addEventListener('click', () => this.close());
    this.root.querySelector('#bp-play').addEventListener('click', (e) => {
      this.playing = !this.playing;
      e.currentTarget.textContent = this.playing ? L('إيقاف مؤقت', 'Pause') : L('تشغيل', 'Play');
      if (this.playing) this.t0 = performance.now() - this.timeMs;
    });
    this.root.querySelector('#bp-loop').addEventListener('click', (e) => {
      this.loop = !this.loop;
      e.currentTarget.setAttribute('aria-pressed', String(this.loop));
    });
    // A tap on the backdrop closes it, but not the tap that opened it: the overlay lands under
    // the finger, so the same press would close what it just opened.
    this.root.addEventListener('click', (e) => {
      if (performance.now() - this.openedAt < 300) return;
      if (e.target === this.root || e.target.classList.contains('bp-stage')) this.close();
    });
  }

  onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
    if (e.code === 'Space') { e.preventDefault(); this.root?.querySelector('#bp-play')?.click(); }
  }

  async tick(now) {
    if (!this.root) return;
    this.raf = requestAnimationFrame((t) => this.tick(t));
    if (!this.playing) return;
    if (now - this.lastPaint < 33) return; // 30 fps is plenty for a preview and keeps a phone cool
    this.lastPaint = now;
    const total = Math.max(1, this.timelineMs());
    let t = now - this.t0;
    if (t >= total) {
      if (this.loop) { this.t0 = now; t = 0; } else { t = total - 1; this.playing = false; this.root.querySelector('#bp-play').textContent = L('تشغيل', 'Play'); }
    }
    this.timeMs = t;
    const { index } = this.frameAt(t);
    if (index !== this.preparedIndex) await this.prepare(index);
    this.paint(false);
  }

  paint(force) {
    const doc = this.prepared || this.store.doc;
    if (!this.ctx || !doc) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = Math.min(this.canvas.width / doc.width, this.canvas.height / doc.height);
    const ox = (this.canvas.width - doc.width * s) / 2;
    const oy = (this.canvas.height - doc.height * s) / 2;
    this.ctx.save();
    this.ctx.translate(ox, oy);
    try { renderDocument(doc, this.ctx, { scale: s, timeMs: this.timeMs }); } catch { /* one bad frame must not kill the preview */ }
    this.ctx.restore();
    const label = this.root?.querySelector('#bp-time');
    if (label) label.textContent = `${(this.timeMs / 1000).toFixed(2)}s`;
    if (force) this.lastPaint = performance.now();
  }

  close() {
    window.removeEventListener('keydown', this.onKey);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.root?.remove();
    this.root = null;
    this.canvas = null;
    this.ctx = null;
    this.prepared = null;
    this.preparedIndex = -1;
  }
}

export function openPreview(store) {
  const p = new Preview(store);
  p.open();
  return p;
}

// The way in: a small floating button that is always on screen. The timeline strip scrolls
// sideways, so a chip inside it can end up clipped — this one cannot.
export function mountPreviewButton(store) {
  if (document.getElementById('bp-open')) return null;
  const b = document.createElement('button');
  b.id = 'bp-open';
  b.type = 'button';
  b.title = L('معاينة كبيرة بملء الشاشة', 'Big full-screen preview');
  b.innerHTML = `<span aria-hidden="true">▶</span><span class="bp-open-label">${L('معاينة', 'Preview')}</span>`;
  b.addEventListener('click', () => openPreview(store));
  document.body.appendChild(b);
  return b;
}
