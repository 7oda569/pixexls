// Dependency graph (req. 204): who needs what inside one document. The registry (205) says which
// outside things a design needs; this says what breaks when a single thing is removed — a layer others
// clip to, a group whose members go with it, a font or an image that layers are built on.

import { collectResources } from './resource-registry.js';

// One pass over the document. Nodes are layers, groups and outside resources; edges point from the
// thing that would break to the thing it depends on, so "dependents of X" is one lookup.
export function buildGraph(doc) {
  const layers = Array.isArray(doc?.layers) ? doc.layers : [];
  const groups = Array.isArray(doc?.groups) ? doc.groups : [];
  const registry = collectResources(doc);
  const nodes = new Map();
  const add = (node) => { nodes.set(node.id, node); return node; };

  for (const g of groups) add({ id: `group:${g.id}`, kind: 'group', name: g.name || g.id, ref: g.id });
  for (const l of layers) add({ id: `layer:${l.id}`, kind: 'layer', name: l.name || l.id, ref: l.id, type: l.type });
  for (const r of registry.all) {
    const id = r.kind === 'font' ? `font:${r.family}` : `res:${r.kind}:${r.name}`;
    if (!nodes.has(id)) add({ id, kind: 'resource', name: r.name, ref: r.name, resKind: r.kind, present: r.present });
  }

  // edges: { from: dependent node id, to: dependency node id, why }
  const edges = [];
  for (const l of layers) {
    if (l.group) edges.push({ from: `layer:${l.id}`, to: `group:${l.group}`, why: 'group' });
    if (l.clipTo) edges.push({ from: `layer:${l.id}`, to: `layer:${l.clipTo}`, why: 'clip' });
    if (l.type === 'text') edges.push({ from: `layer:${l.id}`, to: `font:${String(l.font || 'Cairo')}`, why: 'font' });
    for (const op of l.ops || []) {
      if (op.type === 'image' && op.src) {
        const name = op.name || `${l.name || l.id} — صورة`;
        const target = [...nodes.values()].find((n) => n.kind === 'resource' && n.resKind === 'image' && n.name === name);
        if (target) edges.push({ from: `layer:${l.id}`, to: target.id, why: 'image' });
      }
    }
    if (l.smartId) {
      const target = [...nodes.values()].find((n) => n.kind === 'resource' && n.resKind === 'smart' && n.name === l.smartId);
      if (target) edges.push({ from: `layer:${l.id}`, to: target.id, why: 'smart' });
    }
    if (l.type === 'video' && l.assetId) {
      const target = [...nodes.values()].find((n) => n.kind === 'resource' && n.resKind === 'video' && n.name === l.assetId);
      if (target) edges.push({ from: `layer:${l.id}`, to: target.id, why: 'video' });
    }
  }

  const dependents = new Map();
  for (const e of edges) {
    const list = dependents.get(e.to) || [];
    list.push(e);
    dependents.set(e.to, list);
  }
  return { nodes: [...nodes.values()], edges, dependents, registry };
}

const WHY = {
  group: ['عضو في المجموعة', 'member of the group'],
  clip: ['بيتقص على الطبقة دي', 'clipped to this layer'],
  font: ['محتاج الخط ده', 'needs this font'],
  image: ['بيستخدم الصورة دي', 'uses this image'],
  smart: ['بيستخدم المصدر الذكي ده', 'uses this smart source'],
  video: ['بيستخدم ملف الفيديو ده', 'uses this clip']
};

export function whyLabel(why, ar = true) {
  const row = WHY[why] || ['', ''];
  return ar ? row[0] : row[1];
}

// What actually happens if this node is deleted: the layers that go with it, grouped by reason.
export function impactOf(graph, nodeId) {
  const hits = graph.dependents.get(nodeId) || [];
  const byReason = new Map();
  for (const e of hits) {
    const node = graph.nodes.find((n) => n.id === e.from);
    const key = e.why;
    const list = byReason.get(key) || [];
    list.push(node ? node.name : e.from);
    byReason.set(key, list);
  }
  return { total: hits.length, byReason: [...byReason.entries()].map(([why, names]) => ({ why, names })) };
}
