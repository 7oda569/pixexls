// A 3D object that stays live inside the design: the layer keeps the scene (mesh or imported
// geometry, materials, textures, animation) and the canvas asks for its pose at the current time.
// That is what makes a moving 3D object reach the MP4 export — the exporter renders frame by
// frame, and every frame asks this module for a different pose.
import { createRenderer, MESHES } from './webgl3d-engine.js';
import { resolvedGeometry } from './geometry-edit.js';

const DEG = Math.PI / 180;

// Cached renderer + canvas per layer id, so a 30-frame export does not compile shaders 30 times.
const canvases = new Map();
const renderers = new Map();
const images = new Map(); // layer id -> { base, normal, env } (decoded Image objects)

export function defaultSceneAnim() {
  return { autoRotate: true, axis: 'y', speedDeg: 60, durationMs: 3000, keys: [] };
}

export function sceneAnimOf(layer) {
  const anim = layer && layer.scene && layer.scene.anim;
  return anim ? { ...defaultSceneAnim(), ...anim } : defaultSceneAnim();
}

function lerp(a, b, t) { return a + (b - a) * t; }

// The pose at a moment on the timeline: keyframes first, then the automatic spin on top.
export function scene3dPoseAt(layer, timeMs = 0) {
  const scene = (layer && layer.scene) || {};
  const anim = sceneAnimOf(layer);
  const keys = (anim.keys || []).slice().sort((a, b) => a.t - b.t);
  let pose = {
    rotX: Number(scene.rotX) || 0.35,
    rotY: Number(scene.rotY) || 0.6,
    zoom: Number(scene.zoom) || 3.1,
    scale: 1
  };
  if (keys.length === 1) {
    pose = { ...pose, ...keys[0] };
  } else if (keys.length > 1) {
    const t = Math.max(keys[0].t, timeMs);
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
    }
    const span = Math.max(1, b.t - a.t);
    const k = Math.max(0, Math.min(1, (t - a.t) / span));
    pose = {
      rotX: lerp(Number(a.rotX ?? pose.rotX), Number(b.rotX ?? pose.rotX), k),
      rotY: lerp(Number(a.rotY ?? pose.rotY), Number(b.rotY ?? pose.rotY), k),
      zoom: lerp(Number(a.zoom ?? pose.zoom), Number(b.zoom ?? pose.zoom), k),
      scale: lerp(Number(a.scale ?? 1), Number(b.scale ?? 1), k)
    };
  }
  if (anim.autoRotate && Number(anim.speedDeg)) {
    const turn = Number(anim.speedDeg) * (Math.max(0, timeMs) / 1000) * DEG;
    if (anim.axis === 'x') pose.rotX += turn;
    else if (anim.axis === 'z') pose.rotY += turn; // the engine spins about Y; Z spin is not modelled
    else pose.rotY += turn;
  }
  return pose;
}

export function scene3dAnimated(layer) {
  const anim = sceneAnimOf(layer);
  return (anim.autoRotate && Number(anim.speedDeg) !== 0) || (anim.keys || []).length > 1;
}

export function docHasAnimatedScene(doc) {
  return !!doc && (doc.layers || []).some((l) => l.type === 'scene3d' && l.visible !== false && scene3dAnimated(l));
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Textures live in the layer as data URLs (a project must survive a reload), so they have to be
// decoded before a synchronous render loop can use them.
export async function preloadSceneImages(layers) {
  const list = Array.isArray(layers) ? layers : (layers ? layers.layers || [] : []);
  for (const layer of list) {
    if (!layer || layer.type !== 'scene3d') continue;
    const tex = (layer.scene && layer.scene.textures) || {};
    const existing = images.get(layer.id) || {};
    if (tex.base && existing.base && existing.base.src === tex.base
      && (existing.normal ? existing.normal.src === tex.normal : !tex.normal)
      && (existing.env ? existing.env.src === tex.env : !tex.env)) continue;
    const [base, normal, env] = await Promise.all([loadImage(tex.base), loadImage(tex.normal), loadImage(tex.env)]);
    images.set(layer.id, { base, normal, env });
  }
}

function geometryFor(layer) {
  // Edits (dragged vertices) are applied on top of the base mesh here, so the canvas, the video
  // export and the GLB all see the same shape.
  return resolvedGeometry((layer && layer.scene) || {});
}

// The layer's pixels at a moment in time.
export function scene3dCanvas(layer, timeMs = 0, size = null) {
  const scene = (layer && layer.scene) || {};
  const px = Math.max(16, Math.round(size || Math.min(layer.w || 512, layer.h || 512)));
  let entry = canvases.get(layer.id);
  if (!entry || entry.width !== px || entry.height !== px) {
    const cv = document.createElement('canvas');
    cv.width = px; cv.height = px;
    entry = cv;
    canvases.set(layer.id, cv);
    renderers.delete(layer.id);
  }
  let renderer = renderers.get(layer.id);
  if (!renderer) {
    renderer = createRenderer(entry);
    if (!renderer) return null;
    renderers.set(layer.id, renderer);
  }
  const geo = geometryFor(layer);
  const editCount = (scene.vertexEdits || []).length;
  const geoKey = `${geo.positions.length}:${scene.mesh || ''}:${editCount}:${scene.editRev || 0}`;
  if (renderer.__geoKey !== geoKey) {
    renderer.setGeometry(geo.positions, geo.normals, geo.uvs);
    renderer.__geoKey = geoKey;
  }
  const tex = images.get(layer.id) || {};
  renderer.setTexture(tex.base || null);
  renderer.setNormalMap(tex.normal || null);
  renderer.setEnvMap(tex.env || null);
  const pose = scene3dPoseAt(layer, timeMs);
  // The renderer's only size control is the camera distance, so a key's scale becomes zoom/scale.
  const sized = Math.max(0.05, Number(pose.scale) || 1);
  renderer.render({
    rotX: pose.rotX,
    rotY: pose.rotY,
    zoom: Math.max(0.6, pose.zoom / sized),
    color: scene.color || '#7c5cff',
    env: scene.env == null ? 0.45 : scene.env,
    roughness: scene.roughness == null ? 0.35 : scene.roughness,
    metalness: scene.metalness == null ? 0 : scene.metalness,
    normalScale: scene.normalScale == null ? 1 : scene.normalScale,
    background: null
  });
  return entry;
}

export function dropScene3dCache(layerId) {
  canvases.delete(layerId);
  renderers.delete(layerId);
  images.delete(layerId);
}
