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
