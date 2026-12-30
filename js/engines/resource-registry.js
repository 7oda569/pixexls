// Resource registry (req. 205): every outside thing the design depends on — fonts, images, smart
// sources, video clips — with the ones that are MISSING called out first. It reads the document that
// is actually open: a font counts as used because a text layer names it, not because a list says so.

export const KINDS = {
  font: { ar: 'خط', en: 'font' },
  image: { ar: 'صورة', en: 'image' },
  smart: { ar: 'مصدر ذكي', en: 'smart source' },
  video: { ar: 'فيديو', en: 'video' }
};

// A font is available when the browser can actually set type in it. `document.fonts.check()` is not
// enough: for a family that is neither declared nor installed it answers true (there is nothing to
// load), which is exactly the case this registry exists to catch. So the test measures: the same text
// at the same size, once with the family in front of a fallback and once with the fallback alone. If
// the widths match, the family resolved to nothing.
const GENERIC = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace'];
const PROBE = 'mmmmmmmmmmlliWWQ';

export function fontAvailable(family) {
  const name = String(family || '').trim();
  if (!name) return false;
  if (GENERIC.includes(name.toLowerCase())) return true;
  try {
    if (typeof document === 'undefined') return true;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return true;
    const width = (stack) => { ctx.font = `72px ${stack}`; return Math.round(ctx.measureText(PROBE).width * 100) / 100; };
    for (const fallback of ['monospace', 'serif', 'sans-serif']) {
      if (width(`"${name}", ${fallback}`) !== width(fallback)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function loadedFamilies() {
  try {
    return [...document.fonts].map((f) => String(f.family || '').replace(/^["']|["']$/g, ''));
  } catch {
    return [];
  }
}

const isDataUrl = (src) => /^data:image\//i.test(String(src || ''));
const isBlobOrHttp = (src) => /^(blob:|https?:)/i.test(String(src || ''));

// The whole registry in one pass. `missing` is what the panel puts on top and what the count reports.
export function collectResources(doc, { available = fontAvailable, families = loadedFamilies() } = {}) {
  const layers = Array.isArray(doc?.layers) ? doc.layers : [];
  const registry = doc?.smartObjects || {};
  const fonts = new Map();
  const items = [];

  for (const layer of layers) {
    const layerName = layer.name || layer.id;
    if (layer.type === 'text') {
      const family = String(layer.font || 'Cairo');
      const row = fonts.get(family) || { family, layers: [], characters: 0 };
      row.layers.push(layerName);
      row.characters += String(layer.text || '').length;
      fonts.set(family, row);
    }
    if (layer.smartId) {
      const entry = registry[layer.smartId];
      items.push({
        kind: 'smart', layerId: layer.id, layerName, name: layer.smartId,
        present: !!(entry && entry.src), reason: entry && entry.src ? '' : 'missingSource'
      });
    }
    for (const op of layer.ops || []) {
      if (op.type !== 'image' || !op.src) continue;
      items.push({
        kind: 'image', layerId: layer.id, layerName, name: op.name || `${layerName} — صورة`,
        present: isDataUrl(op.src), reason: isDataUrl(op.src) ? '' : (isBlobOrHttp(op.src) ? 'externalSource' : 'brokenSource')
      });
    }
    if (layer.type === 'video') {
      items.push({
        kind: 'video', layerId: layer.id, layerName, name: layer.assetId || layerName,
        present: !!layer.assetId, reason: layer.assetId ? '' : 'missingClip'
      });
    }
  }

  const fontRows = [...fonts.values()].map((f) => ({
    kind: 'font', family: f.family, layers: f.layers, characters: f.characters,
    present: available(f.family),
    reason: available(f.family) ? '' : (families.some((x) => x.toLowerCase() === f.family.toLowerCase()) ? 'notLoadedYet' : 'notAvailable')
  }));

  const all = [...fontRows.map((f) => ({ ...f, name: f.family, layerName: f.layers.join(' · ') })), ...items];
  const missing = all.filter((r) => !r.present);
  return {
    all, missing,
    counts: {
      total: all.length,
      missing: missing.length,
      fonts: fontRows.length,
      images: items.filter((i) => i.kind === 'image').length,
      smart: items.filter((i) => i.kind === 'smart').length,
      video: items.filter((i) => i.kind === 'video').length
    },
    layersWithoutFont: layers.filter((l) => l.type === 'text' && !String(l.font || '').trim()).length
  };
}

export function reasonLabel(reason, ar = true) {
  const map = {
    missingSource: ['المصدر الأصلي مش موجود في المستند', 'The original source is gone from the document'],
    brokenSource: ['الرابط مكسور', 'The link is broken'],
    externalSource: ['مصدر خارجي — ممكن يبوظ لو النت قطع', 'External source — it can fail offline'],
    missingClip: ['ملف الفيديو مش في تخزين المشروع', 'The clip is not in project storage'],
    notAvailable: ['الخط مش موجود ولا محمّل', 'The font is not installed or loaded'],
    notLoadedYet: ['الخط في المشروع بس لسه ما اتحمّلش', 'The font is in the project but not loaded yet']
  };
  const row = map[reason] || ['', ''];
  return ar ? row[0] : row[1];
}
