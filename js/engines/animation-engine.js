// Animation engine — the pure maths behind the timeline tween: easing curves,
// colour mixing and one interpolated snapshot between two frames. No DOM here,
// so it can be unit-tested in Node (tests/unit.mjs).

export const PROPERTY_GROUPS = {
  position: ['x', 'y'],
  size: ['w', 'h'],
  opacity: ['opacity'],
  rotation: ['rotation'],
  scale: ['scaleX', 'scaleY'],
  color: ['fill', 'stroke', 'color']
};

export const EASINGS = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))
};

const hexToRgb = (v) => {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

// Mix two hex colours; null when either side is not a plain hex colour.
export function lerpColor(from, to, t) {
  const p = hexToRgb(from);
  const q = hexToRgb(to);
  if (!p || !q) return null;
  const c = p.map((v, i) => Math.round(v + (q[i] - v) * t));
  return '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

export function keysFor(props) {
  const chosen = (Array.isArray(props) && props.length ? props : Object.keys(PROPERTY_GROUPS))
    .filter((g) => PROPERTY_GROUPS[g]);
  return { chosen, keys: [...new Set(chosen.flatMap((g) => PROPERTY_GROUPS[g]))] };
}

// One snapshot between `fromSnap` and `toSnap`. Layers are matched by id, so a
// layer that only exists in one of the frames cannot break the tween.
export function interpolateFrames(fromSnap, toSnap, t, easing = 'linear', props = null) {
  const { keys } = keysFor(props);
  const ease = EASINGS[easing] || EASINGS.linear;
  const k = ease(Math.max(0, Math.min(1, t)));
  const snap = JSON.parse(JSON.stringify(fromSnap));
  const byId = new Map(((toSnap && toSnap.layers) || []).map((l) => [l.id, l]));
  snap.layers = (snap.layers || []).map((layer, i) => {
    const target = byId.get(layer.id) || ((toSnap && toSnap.layers) || [])[i];
    if (!target) return layer;
    const out = { ...layer };
    keys.forEach((key) => {
      const from = layer[key];
      const to = target[key];
      const mixed = lerpColor(from, to, k);
      if (mixed) { out[key] = mixed; return; }
      const f = Number(from);
      const g = Number(to);
      if (Number.isFinite(f) && Number.isFinite(g)) out[key] = f + (g - f) * k;
    });
    return out;
  });
  return snap;
}

// ---------- frame-to-frame transitions (used by the video export) ----------
export const TRANSITIONS = ['none', 'fade', 'slide', 'wipe'];

// Draw frame B over frame A at progress t (0 → A, 1 → B). `drawA`/`drawB` are
// callbacks that paint one frame into the context.
export function drawTransition(ctx, drawA, drawB, t, kind = 'none', width = 0, height = 0) {
  const p = Math.max(0, Math.min(1, t));
  const w = width || ctx.canvas.width;
  const h = height || ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (kind === 'slide') {
    drawA(ctx, -w * p, 0);
    drawB(ctx, w * (1 - p), 0);
  } else if (kind === 'wipe') {
    drawA(ctx, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w * p, h);
    ctx.clip();
    drawB(ctx, 0, 0);
    ctx.restore();
  } else if (kind === 'fade') {
    drawA(ctx, 0, 0);
    ctx.save();
    ctx.globalAlpha = p;
    drawB(ctx, 0, 0);
    ctx.restore();
  } else {
    drawA(ctx, 0, 0);
    if (p >= 1) drawB(ctx, 0, 0);
  }
  ctx.restore();
}
