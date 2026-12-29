// GLB export — the 3D object you orbited in the panel comes back out as a real .glb file,
// which any 3D tool (Blender, Windows 3D Viewer, three.js) can open. No library: the format
// is a 12-byte header, one JSON chunk and one binary chunk, written here by hand.
//
// What travels: the geometry (positions/normals/UVs), the colour as a PBR base colour, and the
// texture image when one is set. What does not: the camera angle (a GLB has no camera here) and
// the transparent background (a background is the editor's, not the object's).

const MAGIC = 0x46546c67; // 'glTF'
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

function pad4(n) { return (4 - (n % 4)) % 4; }

// glTF stores colours linearly; the panel colour is sRGB, so convert instead of copying.
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToLinearRgba(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  const n = m ? parseInt(m[1], 16) : 0x7c5cff;
  return [
    srgbToLinear(((n >> 16) & 255) / 255),
    srgbToLinear(((n >> 8) & 255) / 255),
    srgbToLinear((n & 255) / 255),
    1
  ];
}

/**
 * Build a .glb (ArrayBuffer) from one triangle mesh.
 * positions/normals/uvs are plain arrays or typed arrays of floats, matching lengths.
 * texturePng is the raw bytes of a PNG (or null); baseColorHex is used when there is none.
 */
export function buildGlb({ positions, normals, uvs, texturePng = null, baseColorHex = '#7c5cff', roughnessFactor = 0.6, metallicFactor = 0.1, normalPng = null, normalScale = 1, name = 'Pixexls' } = {}) {
  const pos = Float32Array.from(positions || []);
  const vertexCount = Math.floor(pos.length / 3);
  if (!vertexCount) throw new Error('noGeometry');
  const nrm = normals && normals.length === vertexCount * 3 ? Float32Array.from(normals) : null;
  const tex = uvs && uvs.length === vertexCount * 2 ? Float32Array.from(uvs) : null;

  const chunks = [];
  let offset = 0;
  const pushView = (typed, target) => {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const view = { buffer: 0, byteOffset: offset, byteLength: bytes.byteLength };
    if (target) view.target = target;
    chunks.push({ bytes, pad: pad4(bytes.byteLength) });
    offset += bytes.byteLength + pad4(bytes.byteLength);
    return view;
  };

  const bufferViews = [];
  const accessors = [];

  // POSITION (required) — min/max are mandatory for it in glTF 2.0.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertexCount; i++) {
    for (let k = 0; k < 3; k++) {
      const v = pos[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  bufferViews.push(pushView(pos, 34962)); // ARRAY_BUFFER
  accessors.push({ bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3', min, max });
  let next = 1;

  const attributes = { POSITION: 0 };
  if (nrm) {
    bufferViews.push(pushView(nrm, 34962));
    accessors.push({ bufferView: next, componentType: 5126, count: vertexCount, type: 'VEC3' });
    attributes.NORMAL = next;
    next += 1;
  }
  if (tex) {
    bufferViews.push(pushView(tex, 34962));
    accessors.push({ bufferView: next, componentType: 5126, count: vertexCount, type: 'VEC2' });
    attributes.TEXCOORD_0 = next;
    next += 1;
  }

  const material = {
    name: 'Pixexls material',
    pbrMetallicRoughness: {
      baseColorFactor: hexToLinearRgba(baseColorHex),
      metallicFactor: Math.max(0, Math.min(1, Number(metallicFactor) || 0)),
      roughnessFactor: Math.max(0, Math.min(1, Number(roughnessFactor) || 0))
    },
    doubleSided: true
  };

  const json = {
    asset: { version: '2.0', generator: 'Pixexls' },
    scene: 0,
    scenes: [{ nodes: [0], name }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes, material: 0, mode: 4 }] }],
    materials: [material],
    accessors,
    bufferViews,
    buffers: [{ byteLength: 0 }]
  };

  const addImage = (bytes) => {
    const view = pushView(new Uint8Array(bytes), null);
    bufferViews.push(view);
    json.images = json.images || [];
    json.images.push({ bufferView: bufferViews.length - 1, mimeType: 'image/png' });
    return json.images.length - 1;
  };

  if (texturePng && tex) {
    const img = addImage(texturePng);
    json.samplers = [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }];
    json.textures = [{ sampler: 0, source: img }];
    json.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  }

  // Normal map: same file-level plumbing, but it needs UVs and its own texture entry.
  if (normalPng && tex) {
    const img = addImage(normalPng);
    json.samplers = json.samplers || [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }];
    json.textures = json.textures || [];
    json.textures.push({ sampler: 0, source: img });
    json.materials[0].normalTexture = { index: json.textures.length - 1, scale: Math.max(0, Math.min(4, Number(normalScale) || 0)) };
  }

  // The binary chunk, padded to 4 bytes with zeros.
  const binLength = chunks.reduce((s, c) => s + c.bytes.byteLength + c.pad, 0);
  json.buffers[0].byteLength = binLength;

  let jsonText = JSON.stringify(json);
  while (jsonText.length % 4 !== 0) jsonText += ' ';
  const jsonBytes = new TextEncoder().encode(jsonText);

  const total = 12 + 8 + jsonBytes.byteLength + 8 + binLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, JSON_CHUNK, true);
  out.set(jsonBytes, 20);
  let p = 20 + jsonBytes.byteLength;
  dv.setUint32(p, binLength, true);
  dv.setUint32(p + 4, BIN_CHUNK, true);
  p += 8;
  for (const c of chunks) {
    out.set(c.bytes, p);
    p += c.bytes.byteLength + c.pad;
  }
  return out.buffer;
}

// The image the panel holds is an <img>; a GLB needs the file's own bytes back.
export function imageToPngBytes(img) {
  if (!img) return Promise.resolve(null);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, img.naturalWidth || img.width || 1);
  cv.height = Math.max(1, img.naturalHeight || img.height || 1);
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((resolve) => cv.toBlob((b) => {
    if (!b) { resolve(null); return; }
    b.arrayBuffer().then((ab) => resolve(new Uint8Array(ab))).catch(() => resolve(null));
  }, 'image/png'));
}
