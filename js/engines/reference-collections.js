// Reference collections (req. 248): a reference is worth keeping — a palette you liked, a photo whose
// light you are matching. This stores them in the document itself, grouped, with the numbers already
// measured, so a collection travels with the project instead of living in one browser session.

const THUMB_MAX = 220;
const MAX_ITEMS = 60;

export function listCollections(doc) {
  if (!doc) return [];
  if (!Array.isArray(doc.referenceCollections)) doc.referenceCollections = [];
  return doc.referenceCollections;
}

export function createCollection(doc, name) {
  const title = String(name || '').trim();
  if (!title) return { ok: false, reason: 'noName' };
  const list = listCollections(doc);
  if (list.some((c) => c.name === title)) return { ok: false, reason: 'duplicate' };
  const collection = { id: `ref-${Date.now().toString(36)}`, name: title, items: [] };
  list.push(collection);
  return { ok: true, collection };
}

export function renameCollection(doc, id, name) {
  const title = String(name || '').trim();
  const c = listCollections(doc).find((x) => x.id === id);
  if (!c) return { ok: false, reason: 'notFound' };
  if (!title) return { ok: false, reason: 'noName' };
  c.name = title;
  return { ok: true, collection: c };
}

export function deleteCollection(doc, id) {
  const list = listCollections(doc);
  const at = list.findIndex((x) => x.id === id);
  if (at === -1) return { ok: false, reason: 'notFound' };
  list.splice(at, 1);
  return { ok: true };
}

export function addItem(doc, collectionId, item) {
  const c = listCollections(doc).find((x) => x.id === collectionId);
  if (!c) return { ok: false, reason: 'notFound' };
  if (!item || !item.thumb) return { ok: false, reason: 'noThumb' };
  if (c.items.length >= MAX_ITEMS) return { ok: false, reason: 'full', limit: MAX_ITEMS };
  const row = {
    id: `refitem-${Date.now().toString(36)}-${c.items.length}`,
    name: String(item.name || 'مرجع'),
    thumb: item.thumb,
    analysis: item.analysis || null,
    addedAt: Date.now()
  };
  c.items.push(row);
  return { ok: true, item: row };
}

export function removeItem(doc, collectionId, itemId) {
  const c = listCollections(doc).find((x) => x.id === collectionId);
  if (!c) return { ok: false, reason: 'notFound' };
  const at = c.items.findIndex((x) => x.id === itemId);
  if (at === -1) return { ok: false, reason: 'notFound' };
  c.items.splice(at, 1);
  return { ok: true };
}

// A small canvas copy, so a collection does not carry full-size photos in the project file.
export function thumbFromImage(img, max = THUMB_MAX) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

export function totals(doc) {
  const list = listCollections(doc);
  return { collections: list.length, items: list.reduce((n, c) => n + (c.items ? c.items.length : 0), 0) };
}
