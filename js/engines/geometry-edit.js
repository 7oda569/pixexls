// Geometry editing: drag a vertex of the object and the shape changes for real — in the panel, in
// the saved project, and inside the exported .glb.
//
// An edit is stored as a displacement on a vertex *position* (not an index), so the same handle
// moves every copy of that corner (a cube has 36 vertices for 8 corners) and the edit survives a
// mesh rebuild, a snapshot and an undo.
import { MESHES } from './webgl3d-engine.js';

const MAX_MOVE = 0.45; // of the mesh's own size: past this a shape stops looking like itself

export function baseGeometry(scene) {
  const s = scene || {};
  if (s.geometry && s.geometry.positions && s.geometry.positions.length) return s.geometry;
  const build = MESHES[s.mesh] || MESHES.cube;
  return build();
}

const posKey = (x, y, z) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;

// One handle per distinct corner, with every vertex index that sits on it.
export function vertexGroups(positions) {
  const groups = new Map();
  for (let i = 0; i < positions.length; i += 3) {
    const key = posKey(positions[i], positions[i + 1], positions[i + 2]);
    let g = groups.get(key);
    if (!g) { g = { key, x: positions[i], y: positions[i + 1], z: positions[i + 2], indices: [] }; groups.set(key, g); }
    g.indices.push(i / 3);
  }
  return groups;
}

export function sceneExtent(positions) {
  let max = 0;
  for (let i = 0; i < positions.length; i += 3) {
    max = Math.max(max, Math.abs(positions[i]), Math.abs(positions[i + 1]), Math.abs(positions[i + 2]));
  }
  return max || 1;
}

// Displacements, bounded. Anything past the cap is clamped and reported, never silently applied.
export function applyVertexEdits(basePositions, edits) {
  const out = Float32Array.from(basePositions);
  if (!Array.isArray(edits) || !edits.length) return { positions: out, clamped: 0 };
  const groups = vertexGroups(basePositions);
  const cap = sceneExtent(basePositions) * MAX_MOVE;
  let clamped = 0;
  for (const edit of edits) {
    const g = groups.get(edit.p);
    if (!g || !Array.isArray(edit.d)) continue;
    let [dx, dy, dz] = edit.d;
    const len = Math.hypot(dx, dy, dz);
    if (len > cap) {
      const k = cap / len;
      dx *= k; dy *= k; dz *= k;
      clamped += 1;
    }
    for (const idx of g.indices) {
      out[idx * 3] = basePositions[idx * 3] + dx;
      out[idx * 3 + 1] = basePositions[idx * 3 + 1] + dy;
      out[idx * 3 + 2] = basePositions[idx * 3 + 2] + dz;
    }
  }
  return { positions: out, clamped };
}

// Normals have to follow the new shape, or the lighting lies about it. Area-weighted accumulation
// over the triangles, which is what a normal map expects.
export function recomputeNormals(positions) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (let k = 0; k < 9; k += 3) {
      normals[i + k] += nx;
      normals[i + k + 1] += ny;
      normals[i + k + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

function triNormal(a, b, c) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0]
  ];
}

// A move is refused when it turns a triangle inside out (its normal flips against the original) or
// flattens it. Both would show up as a hole or a black patch, so the panel says why instead of
// drawing something broken.
export function wouldCollapse(positions, groups, key, delta) {
  const g = groups.get(key);
  if (!g) return false;
  const moved = new Set(g.indices);
  const before = (i) => {
    const base = i * 3;
    return [positions[base], positions[base + 1], positions[base + 2]];
  };
  const after = (i) => {
    const p = before(i);
    if (!moved.has(i)) return p;
    return [p[0] + delta[0], p[1] + delta[1], p[2] + delta[2]];
  };
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const tri = [i / 3, i / 3 + 1, i / 3 + 2];
    if (!tri.some((idx) => moved.has(idx))) continue;
    const n0 = triNormal(before(tri[0]), before(tri[1]), before(tri[2]));
    const n1 = triNormal(after(tri[0]), after(tri[1]), after(tri[2]));
    if (Math.hypot(n1[0], n1[1], n1[2]) < 1e-7) return true;
    if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0) return true;
  }
  return false;
}

// The geometry to draw: base mesh, edits applied, normals rebuilt only when edits exist.
export function resolvedGeometry(scene) {
  const base = baseGeometry(scene);
  const edits = (scene && scene.vertexEdits) || [];
  if (!edits.length) return { positions: Float32Array.from(base.positions), normals: base.normals, uvs: base.uvs };
  const { positions, clamped } = applyVertexEdits(base.positions, edits);
  return { positions, normals: recomputeNormals(positions), uvs: base.uvs, clamped };
}
