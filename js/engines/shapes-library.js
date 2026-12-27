// Shape library — ready-made vector shapes inserted as editable path layers.
// Points are normalised 0..1 so a preset can be dropped into any document size.

function star(points = 5, inner = 0.45) {
  const nodes = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? 0.5 : 0.5 * inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    nodes.push({ x: 0.5 + Math.cos(a) * r, y: 0.5 + Math.sin(a) * r });
  }
  return nodes;
}

function polygon(sides, radius = 0.5) {
  const nodes = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
    nodes.push({ x: 0.5 + Math.cos(a) * radius, y: 0.5 + Math.sin(a) * radius });
  }
  return nodes;
}

export const SHAPE_PRESETS = [
  { id: 'star5', ar: 'نجمة', en: 'Star', nodes: star(5), closed: true },
  { id: 'star6', ar: 'نجمة سداسية', en: 'Star 6', nodes: star(6, 0.5), closed: true },
  { id: 'triangle', ar: 'مثلث', en: 'Triangle', nodes: polygon(3), closed: true },
  { id: 'diamond', ar: 'معيّن', en: 'Diamond', nodes: polygon(4, 0.5), closed: true },
  { id: 'hexagon', ar: 'سُداسي', en: 'Hexagon', nodes: polygon(6), closed: true },
  { id: 'octagon', ar: 'ثُماني', en: 'Octagon', nodes: polygon(8), closed: true },
  {
    id: 'heart', ar: 'قلب', en: 'Heart', closed: true,
    nodes: [
      { x: 0.5, y: 0.92 }, { x: 0.1, y: 0.55 }, { x: 0.12, y: 0.25 }, { x: 0.32, y: 0.14 },
      { x: 0.5, y: 0.3 }, { x: 0.68, y: 0.14 }, { x: 0.88, y: 0.25 }, { x: 0.9, y: 0.55 }
    ]
  },
  {
    id: 'arrow', ar: 'سهم', en: 'Arrow', closed: true,
    nodes: [
      { x: 0.06, y: 0.4 }, { x: 0.55, y: 0.4 }, { x: 0.55, y: 0.22 }, { x: 0.95, y: 0.5 },
      { x: 0.55, y: 0.78 }, { x: 0.55, y: 0.6 }, { x: 0.06, y: 0.6 }
    ]
  },
  {
    id: 'bubble', ar: 'فقاعة كلام', en: 'Speech bubble', closed: true,
    nodes: [
      { x: 0.08, y: 0.12 }, { x: 0.92, y: 0.12 }, { x: 0.92, y: 0.66 }, { x: 0.45, y: 0.66 },
      { x: 0.28, y: 0.9 }, { x: 0.32, y: 0.66 }, { x: 0.08, y: 0.66 }
    ]
  },
  {
    id: 'blob', ar: 'شكل حر', en: 'Blob', closed: true,
    nodes: [
      { x: 0.5, y: 0.06 }, { x: 0.86, y: 0.24 }, { x: 0.94, y: 0.6 },
      { x: 0.68, y: 0.92 }, { x: 0.3, y: 0.9 }, { x: 0.08, y: 0.58 }, { x: 0.16, y: 0.22 }
    ]
  }
];

// Build a path layer's node list for a document, centred and sized to fit.
export function presetNodes(preset, doc, { size = 0.5, cx = null, cy = null, smooth = true } = {}) {
  const box = Math.min(doc.width, doc.height) * size;
  const centerX = cx ?? doc.width / 2;
  const centerY = cy ?? doc.height / 2;
  const originX = centerX - box / 2;
  const originY = centerY - box / 2;
  return preset.nodes.map((n) => ({
    x: Math.round(originX + n.x * box),
    y: Math.round(originY + n.y * box),
    inX: 0, inY: 0, outX: 0, outY: 0,
    smooth
  }));
}
