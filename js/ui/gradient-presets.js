// Shared gradient presets — the desktop dock and the phone editor panel use the same list.
export const GRADIENTS = [
  { id: 'purple', type: 'linear', angle: 90, from: '#a78bfa', to: '#7c3aed' },
  { id: 'sunset', type: 'linear', angle: 120, from: '#f59e0b', to: '#ef4444' },
  { id: 'ocean', type: 'linear', angle: 90, from: '#22d3ee', to: '#1d4ed8' },
  { id: 'mint', type: 'linear', angle: 135, from: '#34d399', to: '#0f766e' },
  { id: 'mono', type: 'linear', angle: 90, from: '#ffffff', to: '#111827' },
  { id: 'rose', type: 'radial', from: '#fda4af', to: '#9f1239' },
  { id: 'glow', type: 'radial', from: '#fde68a', to: '#7c3aed' },
  { id: 'night', type: 'radial', from: '#312e81', to: '#0b0616' }
];

export function gradientCss(g) {
  return g.type === 'radial'
    ? `radial-gradient(circle, ${g.from}, ${g.to})`
    : `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})`;
}

export function gradientSpec(g) {
  return { type: g.type, angle: g.angle ?? 0, from: g.from, to: g.to };
}

// Where a gradient should land for the current selection.
export function gradientTarget(store) {
  const layer = store.active;
  const doc = store.doc;
  const rasterHasPixels = !!layer && layer.type === 'raster' && Array.isArray(layer.ops) &&
    layer.ops.some((op) => op && op.type !== 'clear');
  if (layer && (layer.type === 'shape' || layer.type === 'text')) {
    return { kind: 'fill', layer, has: !!layer.gradient, name: layer.name || '' };
  }
  if (rasterHasPixels) return { kind: 'tint', layer, has: !!layer.gradientTint, name: layer.name || '' };
  return { kind: 'background', layer: null, has: doc.background === 'gradient', name: '' };
}

export function applyGradient(store, g) {
  const target = gradientTarget(store);
  const spec = gradientSpec(g);
  if (target.kind === 'fill') store.updateLayer(target.layer.id, { gradient: spec }, { label: 'shape-gradient', coalesce: false });
  else if (target.kind === 'tint') store.updateLayer(target.layer.id, { gradientTint: { ...spec, strength: 100 } }, { label: 'raster-gradient', coalesce: false });
  else store.setBackgroundGradient(spec);
  return target;
}

export function clearGradient(store) {
  const target = gradientTarget(store);
  if (target.kind === 'fill') store.updateLayer(target.layer.id, { gradient: null }, { label: 'shape-gradient', coalesce: false });
  else if (target.kind === 'tint') store.updateLayer(target.layer.id, { gradientTint: null }, { label: 'raster-gradient', coalesce: false });
  else store.setBackgroundGradient(null);
  return target;
}
