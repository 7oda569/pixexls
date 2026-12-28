// GLB / glTF reader — enough to bring a real model into the 3D panel.
// Reads the binary container, walks the scene nodes, pulls POSITION/NORMAL/indices
// out of the accessors and merges them into one mesh the renderer can draw.
// Honest limits: no textures, no skinning, no morph targets, no animations — geometry
// and its transforms only, which is what the preview renderer can shade.

function readChunks(buffer) {
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('not a GLB file'); // 'glTF'
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`unsupported glTF version ${version}`);
  const total = view.getUint32(8, true);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < Math.min(total, buffer.byteLength)) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, start, length)));
    else if (type === 0x004e4942) bin = new Uint8Array(buffer, start, length);
    offset = start + length + ((4 - (length % 4)) % 4);
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  return { json, bin };
}

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array
};

function readAccessor(gltf, bin, index) {
  const accessor = gltf.accessors?.[index];
  if (!accessor) return null;
  const count = accessor.count | 0;
  const comps = COMPONENTS[accessor.type] || 1;
  const Arr = TYPES[accessor.componentType];
  if (!Arr) return null;
  const out = new Arr(count * comps);
  if (accessor.bufferView == null) return out;
  const view = gltf.bufferViews?.[accessor.bufferView];
  if (!view || !bin) return out;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const stride = view.byteStride || comps * Arr.BYTES_PER_ELEMENT;
  for (let i = 0; i < count; i++) {
    const at = base + i * stride;
    for (let c = 0; c < comps; c++) {
      const p = at + c * Arr.BYTES_PER_ELEMENT;
      if (p + Arr.BYTES_PER_ELEMENT > bin.byteLength) { out[i * comps + c] = 0; continue; }
      out[i * comps + c] = new Arr(bin.buffer, bin.byteOffset + p, 1)[0];
    }
  }
  return out;
}

// 4x4 column-major matrix helpers (glTF stores matrices column-major).
function identityM() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function mulM(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}
function nodeMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return Float32Array.from(node.matrix);
  const m = identityM();
  const t = node.translation || [0, 0, 0];
  const s = node.scale || [1, 1, 1];
  const q = node.rotation || [0, 0, 0, 1];
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  m[0] = (1 - (yy + zz)) * s[0];
  m[1] = (xy + wz) * s[0];
  m[2] = (xz - wy) * s[0];
  m[4] = (xy - wz) * s[1];
  m[5] = (1 - (xx + zz)) * s[1];
  m[6] = (yz + wx) * s[1];
  m[8] = (xz + wy) * s[2];
  m[9] = (yz - wx) * s[2];
  m[10] = (1 - (xx + yy)) * s[2];
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2];
  return m;
}

function applyMatrix(m, v) {
  return [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
  ];
}

// Parse a GLB (ArrayBuffer) into one geometry, normalised to fit a unit-ish box.
export function parseGLB(buffer) {
  const { json, bin } = readChunks(buffer);
  const positions = [];
  const normals = [];
  const uvs = [];

  const walk = (nodeIndex, parent) => {
    const node = json.nodes?.[nodeIndex];
    if (!node) return;
    const world = mulM(parent, nodeMatrix(node));
    if (node.mesh != null) {
      const mesh = json.meshes?.[node.mesh];
      for (const primitive of mesh?.primitives || []) {
        if (primitive.mode != null && primitive.mode !== 4) continue; // triangles only
        const attrs = primitive.attributes || {};
        if (attrs.POSITION == null) continue;
        const pos = readAccessor(json, bin, attrs.POSITION);
        if (!pos) continue;
        const nrm = attrs.NORMAL != null ? readAccessor(json, bin, attrs.NORMAL) : null;
        const uvsAccessor = attrs.TEXCOORD_0 != null ? readAccessor(json, bin, attrs.TEXCOORD_0) : null;
        const idx = primitive.indices != null ? readAccessor(json, bin, primitive.indices) : null;
        const order = idx ? Array.from(idx) : Array.from({ length: pos.length / 3 }, (_, i) => i);
        for (let i = 0; i + 2 < order.length; i += 3) {
          const tri = [order[i], order[i + 1], order[i + 2]];
          for (const vi of tri) {
            const p = applyMatrix(world, [pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]]);
            positions.push(p[0], p[1], p[2]);
            if (uvsAccessor) uvs.push(uvsAccessor[vi * 2] || 0, uvsAccessor[vi * 2 + 1] || 0);
            if (nrm) {
              const n = applyMatrix(world, [nrm[vi * 3], nrm[vi * 3 + 1], nrm[vi * 3 + 2]]);
              const len = Math.hypot(n[0], n[1], n[2]) || 1;
              normals.push(n[0] / len, n[1] / len, n[2] / len);
            }
          }
        }
      }
    }
    for (const child of node.children || []) walk(child, world);
  };

  const scene = json.scenes?.[json.scene ?? 0];
  const roots = scene?.nodes || json.nodes?.map((_, i) => i) || [];
  for (const root of roots) walk(root, identityM());

  if (!positions.length) throw new Error('no triangles in this model');

  // Centre and scale to a ~1 unit box so it always fits the camera.
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], positions[i + c]);
      max[c] = Math.max(max[c], positions[i + c]);
    }
  }
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const scale = 1 / size;
  const outPos = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    outPos[i] = (positions[i] - center[0]) * scale;
    outPos[i + 1] = (positions[i + 1] - center[1]) * scale;
    outPos[i + 2] = (positions[i + 2] - center[2]) * scale;
  }

  let outNrm;
  if (normals.length === positions.length) {
    outNrm = new Float32Array(normals);
  } else {
    // No normals in the file: compute flat normals so the shading is not black.
    outNrm = new Float32Array(positions.length);
    for (let i = 0; i < outPos.length; i += 9) {
      const ax = outPos[i], ay = outPos[i + 1], az = outPos[i + 2];
      const bx = outPos[i + 3], by = outPos[i + 4], bz = outPos[i + 5];
      const cx = outPos[i + 6], cy = outPos[i + 7], cz = outPos[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      for (let v = 0; v < 3; v++) { outNrm[i + v * 3] = nx; outNrm[i + v * 3 + 1] = ny; outNrm[i + v * 3 + 2] = nz; }
    }
  }

  return {
    positions: outPos,
    normals: outNrm,
    uvs: uvs.length === outPos.length / 3 * 2 ? new Float32Array(uvs) : null,
    count: outPos.length / 3,
    triangles: outPos.length / 9,
    generator: json.asset?.generator || 'glTF'
  };
}
