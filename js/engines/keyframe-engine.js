// Keyframes on any layer — not only 3D. A layer keeps a small list of keys (time + the properties
// that matter for motion) and the renderer asks this module for the pose at the moment it is
// drawing. That is what makes an ordinary image or text layer move inside the exported video.
//
// Pure maths, no DOM: it can be unit-tested in Node.

export const KEY_PROPS = ['x', 'y', 'rotation', 'opacity', 'scaleX', 'scaleY'];

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export function sortKeys(keys) {
  return (keys || []).slice().sort((a, b) => a.t - b.t);
}

// Add or replace the key at this moment, capturing the layer's current values.
export function upsertKey(keys, timeMs, layer) {
  const t = Math.max(0, Math.round(num(timeMs, 0)));
  const key = { t };
  for (const p of KEY_PROPS) key[p] = num(layer && layer[p], p === 'opacity' || p.startsWith('scale') ? 1 : 0);
  const rest = (keys || []).filter((k) => Math.round(k.t) !== t);
  return sortKeys([...rest, key]);
}

const lerp = (a, b, k) => a + (b - a) * k;

// The layer's pose at a moment: linear between the two keys that surround it, held before the
// first and after the last. A property missing from a key falls back to the layer's own value.
export function layerPoseAt(layer, timeMs) {
  const keys = sortKeys((layer && layer.keys) || []);
  const base = {};
  for (const p of KEY_PROPS) base[p] = num(layer && layer[p], p === 'opacity' || p.startsWith('scale') ? 1 : 0);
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
  const k = Math.max(0, Math.min(1, (t - a.t) / span));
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
