// Safe zones: the parts of a social frame that the platform's own UI covers (story header, reply
// bar, captions). Shown as translucent bands on the canvas so a headline does not land under them.
// The numbers are approximations of the common layouts, they are editable, and they never enter an
// export — the bands live on the overlay, not in the artwork.
const KEY = 'pixexls.safeZone.v1';

export const ZONE_PRESETS = [
  { id: 'none', name: 'بدون', width: 0, height: 0, top: 0, bottom: 0, side: 0 },
  { id: 'story', name: 'ستوري ٩:١٦ (تقديري)', width: 1080, height: 1920, top: 250, bottom: 340, side: 0 },
  { id: 'reel', name: 'ريلز/شورتس ٩:١٦ (تقديري)', width: 1080, height: 1920, top: 160, bottom: 420, side: 0 },
  { id: 'tiktok', name: 'تيك توك ٩:١٦ (تقديري)', width: 1080, height: 1920, top: 120, bottom: 480, side: 60 },
  { id: 'post', name: 'بوست مربع (بدون مناطق)', width: 1080, height: 1080, top: 0, bottom: 0, side: 0 }
];

const clamp = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

export function sanitizeZone(zone) {
  if (!zone || zone.id === 'none') return null;
  const preset = ZONE_PRESETS.find((p) => p.id === zone.id);
  return {
    id: String(zone.id || 'custom').slice(0, 20),
    name: String(zone.name || (preset ? preset.name : 'مناطق أمان')).slice(0, 40),
    top: clamp(zone.top, 0, 2000, 0),
    bottom: clamp(zone.bottom, 0, 2000, 0),
    side: clamp(zone.side, 0, 1000, 0)
  };
}

export function readZone() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    return sanitizeZone(raw);
  } catch {
    return null;
  }
}

export function saveZone(zone) {
  const clean = sanitizeZone(zone);
  try {
    if (clean) localStorage.setItem(KEY, JSON.stringify(clean));
    else localStorage.removeItem(KEY);
  } catch { /* private mode: this session only */ }
  return clean;
}

// Bands in document coordinates. A 9:16 preset on a square document keeps its pixel insets, which
// is what the user set them for; the height is the document's own.
export function zoneBands(zone, doc) {
  const clean = sanitizeZone(zone);
  if (!clean || !doc) return [];
  const bands = [];
  if (clean.top > 0) bands.push({ id: 'top', y: 0, h: Math.min(clean.top, doc.height), label: 'شريط المنصة فوق' });
  if (clean.bottom > 0) {
    const h = Math.min(clean.bottom, doc.height);
    bands.push({ id: 'bottom', y: Math.max(0, doc.height - h), h, label: 'شريط المنصة تحت' });
  }
  if (clean.side > 0) {
    const w = Math.min(clean.side, Math.floor(doc.width / 3));
    bands.push({ id: 'left', x: 0, w, h: doc.height, label: 'حافة' });
    bands.push({ id: 'right', x: doc.width - w, w, h: doc.height, label: 'حافة' });
  }
  return bands;
}

// How much of the frame the platform eats, for the panel line.
export function zoneShare(zone, doc) {
  if (!doc || !doc.width || !doc.height) return 0;
  const bands = zoneBands(zone, doc);
  const area = bands.reduce((sum, b) => sum + (b.w || doc.width) * (b.h || doc.height), 0);
  return Math.max(0, Math.min(1, area / (doc.width * doc.height)));
}

// Layers whose box overlaps a platform band, with how much of the layer is covered. Used to warn
// before an export instead of letting a headline ship under the platform's UI.
export function layersInBands(doc, zone) {
  const bands = zoneBands(zone, doc);
  if (!bands.length || !doc) return [];
  const out = [];
  for (const layer of doc.layers || []) {
    if (!layer || layer.visible === false) continue;
    const lx = Number(layer.x) || 0;
    const ly = Number(layer.y) || 0;
    const lw = Math.max(1, Number(layer.w) || 1);
    const lh = Math.max(1, Number(layer.h) || 1);
    // A layer that covers the whole frame is the background, not content: it always overlaps the
    // bands and warning about it would train the user to ignore the warning.
    if ((lw * lh) >= doc.width * doc.height * 0.9) continue;
    for (const band of bands) {
      const bx = band.x || 0;
      const by = band.y || 0;
      const bw = band.w || doc.width;
      const bh = band.h || doc.height;
      const overlapW = Math.max(0, Math.min(lx + lw, bx + bw) - Math.max(lx, bx));
      const overlapH = Math.max(0, Math.min(ly + lh, by + bh) - Math.max(ly, by));
      const area = overlapW * overlapH;
      if (area <= 0) continue;
      out.push({
        layerId: layer.id,
        name: layer.name || 'طبقة',
        band: band.id,
        share: Math.min(1, area / (lw * lh))
      });
      break;
    }
  }
  return out;
}
