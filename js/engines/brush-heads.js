// Brush heads and textures (req. 101). The plain brush paints a smooth line; these heads stamp a real
// tip along the path instead — flat, bristle, spray, charcoal — so free drawing is not one round pen.
// Tips are drawn once per (head, size, hardness, colour) and cached: stamping then costs one drawImage.
//
// Everything is deterministic: the same stroke replayed from the layer's op list has to look exactly
// like it looked while drawing, so the random parts run off a seeded generator, never Math.random.

export const BRUSH_HEADS = [
  { id: 'round', ar: 'مدوّر', en: 'Round' },
  { id: 'soft', ar: 'ناعم', en: 'Soft' },
  { id: 'flat', ar: 'مسطّح', en: 'Flat' },
  { id: 'bristle', ar: 'شعيرات', en: 'Bristle' },
  { id: 'spray', ar: 'سبراي', en: 'Spray' },
  { id: 'charcoal', ar: 'فحم', en: 'Charcoal' }
];

// Heads that stamp a tip. Round and soft keep the fast line path in paint-engine.
export const STAMPED_HEADS = new Set(['flat', 'bristle', 'spray', 'charcoal']);

const cache = new Map();

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return { r: 0, g: 0, b: 0 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

// One tip, drawn in the stroke colour, sized to cover its own soft edge.
function buildTip(head, size, hardness, color) {
  const r = Math.max(1, size / 2);
  const pad = 2;
  const side = Math.ceil(r * 2) + pad * 2;
  const c = makeCanvas(side, side);
  const ctx = c.getContext('2d');
  const cx = side / 2;
  const { r: cr, g: cg, b: cb } = hexToRgb(color);
  const rgb = (a) => `rgba(${cr},${cg},${cb},${a})`;
  const hard = Math.max(0, Math.min(1, hardness));

  if (head === 'flat') {
    // A chisel tip: a bar that is wide across and thin along, with a soft top and bottom edge.
    const w = r * 2;
    const h = Math.max(1.5, r * 0.55);
    const g = ctx.createLinearGradient(cx, cx - h / 2, cx, cx + h / 2);
    g.addColorStop(0, rgb(0));
    g.addColorStop(Math.max(0, 0.5 - hard * 0.5), rgb(1));
    g.addColorStop(Math.min(1, 0.5 + hard * 0.5), rgb(1));
    g.addColorStop(1, rgb(0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - w / 2, cx - h / 2, w, h);
  } else if (head === 'bristle') {
    // Separate hairs: short strokes across the tip, each with its own weight, so edges break up.
    const rand = rng(Math.round(size * 31) + 7);
    const hairs = Math.max(4, Math.round(size / 3));
    ctx.lineCap = 'round';
    for (let i = 0; i < hairs; i += 1) {
      const y = cx - r + (i + 0.5) * (r * 2 / hairs) + (rand() - 0.5) * 1.6;
      const inset = rand() * r * 0.5;
      ctx.strokeStyle = rgb(0.35 + rand() * 0.65 * hard + 0.15);
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - r + inset, y);
      ctx.lineTo(cx + r - inset * 0.6, y + (rand() - 0.5) * 1.2);
      ctx.stroke();
    }
  } else if (head === 'spray') {
    // Airbrush: scattered dots inside the circle, denser in the middle.
    const rand = rng(Math.round(size * 17) + 3);
    const dots = Math.max(12, Math.round(size * size / 26));
    for (let i = 0; i < dots; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r;
      ctx.fillStyle = rgb(0.25 + rand() * 0.6);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cx + Math.sin(a) * d, 0.5 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Charcoal: grainy, uneven, and harder at the centre than at the edge.
    const rand = rng(Math.round(size * 23) + 11);
    const grains = Math.max(20, Math.round(size * size / 14));
    for (let i = 0; i < grains; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r;
      const fall = 1 - (d / r) * (1 - hard * 0.7);
      ctx.fillStyle = rgb(Math.max(0, Math.min(1, fall * (0.25 + rand() * 0.75))));
      const s = 0.6 + rand() * 1.8;
      ctx.fillRect(cx + Math.cos(a) * d, cx + Math.sin(a) * d, s, s);
    }
  }
  return c;
}

function tipFor(head, size, hardness, color) {
  const key = `${head}|${Math.round(size)}|${Math.round(hardness * 20)}|${color}`;
  let tip = cache.get(key);
  if (!tip) {
    tip = buildTip(head, Math.max(2, Math.round(size)), hardness, color);
    if (cache.size > 120) cache.clear();
    cache.set(key, tip);
  }
  return tip;
}

// Stamp a stroke along a list of points. `carry` is returned so a live stroke keeps its spacing
// across segments instead of clumping at every pointer move.
export function stampStroke(ctx, op, points, carry = 0) {
  const pts = points || [];
  if (!pts.length) return carry;
  const size = Math.max(2, op.size || 8);
  const head = STAMPED_HEADS.has(op.head) ? op.head : 'round';
  const hardness = Math.max(0, Math.min(1, op.hardness ?? 0.7));
  const color = op.type === 'eraser' ? '#000000' : (op.color || '#000000');
  const tip = tipFor(head, size, hardness, color);
  const spacing = Math.max(1, size * 0.12);
  let acc = carry;

  const stamp = (x, y, angle) => {
    ctx.save();
    ctx.translate(x, y);
    if (head === 'flat') ctx.rotate(angle + Math.PI / 4);
    ctx.drawImage(tip, -tip.width / 2, -tip.height / 2);
    ctx.restore();
  };

  if (pts.length === 1) {
    stamp(pts[0].x, pts[0].y, 0);
    return 0;
  }
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const angle = Math.atan2(dy, dx);
    let t = acc;
    while (t <= len) {
      stamp(a.x + (dx * t) / len, a.y + (dy * t) / len, angle);
      t += spacing;
    }
    acc = t - len;
  }
  return acc;
}

// Live drawing calls this per pointer move: stamp the new segment only.
export function stampSegment(ctx, op, from, to, carry = 0) {
  return stampStroke(ctx, op, [from, to], carry);
}

export function clearTipCache() {
  cache.clear();
}
