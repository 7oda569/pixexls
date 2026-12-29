// Keyframes on any layer — not only 3D. A layer keeps a small list of keys (time + the properties
// that matter for motion) and the renderer asks this module for the pose at the moment it is
// drawing. That is what makes an ordinary image or text layer move inside the exported video.
//
// Pure maths, no DOM: it can be unit-tested in Node.

export const KEY_PROPS = ['x', 'y', 'rotation', 'opacity', 'scaleX', 'scaleY', 'brightness', 'contrast', 'saturation'];

// The easing belongs to the segment that STARTS at a key: "ease-out" on the key at 0s means the
// move from that key to the next one starts fast and settles.
// A custom curve is the standard CSS cubic-bezier(x1,y1,x2,y2): the two control points shape the
// timing. Solved with a few Newton steps, which is how browsers do it too.
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const dx = sampleX(t) - x;
      const d = slopeX(t);
      if (Math.abs(dx) < 1e-5) break;
      if (Math.abs(d) < 1e-6) break;
      t -= dx / d;
      if (t < 0) t = 0; else if (t > 1) t = 1;
    }
    return sampleY(t);
  };
}

export const KEY_EASINGS = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))
};

export const EASE_NAMES = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'bezier'];

export function easingOf(key) {
  if (!key) return KEY_EASINGS.linear;
  if (key.ease === 'bezier' && Array.isArray(key.bezier) && key.bezier.length === 4) {
    const [x1, y1, x2, y2] = key.bezier.map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
    return cubicBezier(x1, y1, x2, y2);
  }
  return KEY_EASINGS[key.ease] || KEY_EASINGS.linear;
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// Remove exactly one key (the one at this moment), not the whole animation.
export function removeKeyAt(keys, timeMs) {
  const t = Math.round(num(timeMs, 0));
  return sortKeys((keys || []).filter((k) => Math.round(k.t) !== t));
}

export function sortKeys(keys) {
  return (keys || []).slice().sort((a, b) => a.t - b.t);
}

// Add or replace the key at this moment, capturing the layer's current values.
export function upsertKey(keys, timeMs, layer, ease = 'linear', bezier = null) {
  const t = Math.max(0, Math.round(num(timeMs, 0)));
  const known = EASE_NAMES.includes(ease) ? ease : 'linear';
  const key = { t, ease: known };
  if (known === 'bezier' && Array.isArray(bezier) && bezier.length === 4) {
    key.bezier = bezier.map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
  }
  for (const p of KEY_PROPS) {
    const src = ['brightness', 'contrast', 'saturation'].includes(p) ? (layer && layer.adjust && layer.adjust[p]) : (layer && layer[p]);
    key[p] = num(src, p === 'opacity' || p.startsWith('scale') ? 1 : 0);
  }
  const rest = (keys || []).filter((k) => Math.round(k.t) !== t);
  return sortKeys([...rest, key]);
}

const lerp = (a, b, k) => a + (b - a) * k;

// The layer's pose at a moment: linear between the two keys that surround it, held before the
// first and after the last. A property missing from a key falls back to the layer's own value.
export function layerPoseAt(layer, timeMs) {
  const keys = sortKeys((layer && layer.keys) || []);
  const base = {};
  for (const p of KEY_PROPS) {
    const src = ['brightness', 'contrast', 'saturation'].includes(p) ? (layer && layer.adjust && layer.adjust[p]) : (layer && layer[p]);
    base[p] = num(src, p === 'opacity' || p.startsWith('scale') ? 1 : 0);
  }
  if (!keys.length) return base;
  const t = num(timeMs, 0);
  if (t <= keys[0].t) return { ...base, ...pick(keys[0], base) };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { ...base, ...pick(last, base) };
  let a = keys[0], b = last;
  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
  }
  const span = Math.max(1, b.t - a.t);
  const raw = Math.max(0, Math.min(1, (t - a.t) / span));
  const easeFn = easingOf(a);
  const k = Math.max(0, Math.min(1, easeFn(raw)));
  const out = { ...base };
  for (const p of KEY_PROPS) {
    const av = num(a[p], base[p]);
    const bv = num(b[p], base[p]);
    out[p] = lerp(av, bv, k);
  }
  return out;
}

function pick(key, base) {
  const out = {};
  for (const p of KEY_PROPS) out[p] = num(key[p], base[p]);
  return out;
}

export function layerAnimated(layer) {
  return !!(layer && Array.isArray(layer.keys) && layer.keys.length > 1);
}

export function docHasAnimatedLayers(doc) {
  return !!doc && (doc.layers || []).some((l) => l.visible !== false && layerAnimated(l));
}

// Motion belongs to the layer, not to the frame snapshot it happened to be saved in: a frame snap
// taken before the keys were added would otherwise export as a still. This copies the motion of
// each layer (keys, and a 3D layer's animation and vertex edits) from the live document onto the
// snapshot being rendered or exported.
export function carryLayerMotion(liveLayers, targetDoc) {
  if (!targetDoc || !Array.isArray(targetDoc.layers)) return targetDoc;
  const byId = new Map();
  for (const l of (liveLayers || [])) byId.set(l.id, l);
  for (const layer of targetDoc.layers) {
    const live = byId.get(layer.id);
    if (!live) continue;
    if (Array.isArray(live.keys) && live.keys.length) layer.keys = live.keys.map((k) => ({ ...k }));
    if (layer.type === 'scene3d' && live.type === 'scene3d' && live.scene) {
      layer.scene = layer.scene || {};
      if (live.scene.anim) layer.scene.anim = JSON.parse(JSON.stringify(live.scene.anim));
      if (Array.isArray(live.scene.vertexEdits)) layer.scene.vertexEdits = live.scene.vertexEdits.map((e) => ({ p: e.p, d: [...e.d] }));
      if (live.scene.editRev) layer.scene.editRev = live.scene.editRev;
    }
  }
  return targetDoc;
}
