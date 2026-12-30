import { createShapeLayer, createTextLayer, addLayer, uniqueName } from './layer-engine.js';
import { flatten } from './export-engine.js';

// Design pattern library (req. 244) — ready layouts built from real layers (shapes and text), sized
// from the document itself. A pattern is a recipe, not a picture: what lands on the canvas is
// editable, named, and undone in one step.
const M = (doc) => Math.round(Math.min(doc.width, doc.height) * 0.06);

export const PATTERNS = [
  {
    id: 'hero', cat: 'layout', nameAr: 'هيرو بعنوان', nameEn: 'Hero with headline',
    noteAr: 'شريط علوي + عنوان كبير + سطر وصف + زر.',
    noteEn: 'Top band, big headline, one description line, and a button.',
    build(doc) {
      const m = M(doc);
      const bandH = Math.round(doc.height * 0.45);
      return [
        { type: 'shape', name: 'هيرو — خلفية', shape: 'rect', fill: '#1d2939', radius: 0, x: 0, y: 0, w: doc.width, h: bandH },
        { type: 'text', name: 'هيرو — عنوان', text: 'عنوان رئيسي', size: Math.round(doc.width * 0.055), color: '#f9fafb', x: m, y: Math.round(bandH * 0.32), w: doc.width - m * 2, h: Math.round(doc.width * 0.09) },
        { type: 'text', name: 'هيرو — وصف', text: 'سطر وصف قصير تحت العنوان', size: Math.round(doc.width * 0.022), color: '#98a2b3', x: m, y: Math.round(bandH * 0.5), w: doc.width - m * 2, h: Math.round(doc.width * 0.06) },
        { type: 'shape', name: 'هيرو — زر', shape: 'rect', fill: '#e8b464', radius: 12, x: m, y: Math.round(bandH * 0.68), w: Math.round(doc.width * 0.28), h: Math.round(doc.width * 0.06) }
      ];
    }
  },
  {
    id: 'card', cat: 'layout', nameAr: 'بطاقة', nameEn: 'Card',
    noteAr: 'بطاقة بحواف مدوّرة + صورة + عنوان + نص.',
    noteEn: 'Rounded card with an image block, a title and body text.',
    build(doc) {
      const m = M(doc);
      const w = Math.round(doc.width * 0.42);
      const h = Math.round(doc.height * 0.34);
      return [
        { type: 'shape', name: 'بطاقة — خلفية', shape: 'rect', fill: '#1d2939', radius: 24, x: m, y: m, w, h },
        { type: 'shape', name: 'بطاقة — صورة', shape: 'rect', fill: '#344054', radius: 16, x: m + 16, y: m + 16, w: w - 32, h: Math.round(h * 0.5) },
        { type: 'text', name: 'بطاقة — عنوان', text: 'عنوان البطاقة', size: Math.round(doc.width * 0.02), color: '#f9fafb', x: m + 16, y: m + Math.round(h * 0.58), w: w - 32, h: Math.round(doc.width * 0.05) },
        { type: 'text', name: 'بطاقة — نص', text: 'نص قصير يشرح البطاقة', size: Math.round(doc.width * 0.014), color: '#98a2b3', x: m + 16, y: m + Math.round(h * 0.72), w: w - 32, h: Math.round(doc.width * 0.04) }
      ];
    }
  },
  {
    id: 'navbar', cat: 'navigation', nameAr: 'شريط تنقل', nameEn: 'Navigation bar',
    noteAr: 'شريط أعلى + اسم + ٣ روابط.',
    noteEn: 'Top bar with a name and three links.',
    build(doc) {
      const m = M(doc);
      const h = Math.round(doc.height * 0.08);
      const linkW = Math.round(doc.width * 0.12);
      const layers = [
        { type: 'shape', name: 'تنقل — شريط', shape: 'rect', fill: '#111827', radius: 0, x: 0, y: 0, w: doc.width, h },
        { type: 'text', name: 'تنقل — الاسم', text: 'الاسم', size: Math.round(doc.width * 0.02), color: '#f9fafb', x: m, y: Math.round(h * 0.3), w: Math.round(doc.width * 0.3), h: Math.round(h * 0.5) }
      ];
      ['الرئيسية', 'الأعمال', 'تواصل'].forEach((label, i) => {
        layers.push({ type: 'text', name: `تنقل — ${label}`, text: label, size: Math.round(doc.width * 0.014), color: '#cbd5e1', x: doc.width - m - linkW * (3 - i), y: Math.round(h * 0.34), w: linkW, h: Math.round(h * 0.4) });
      });
      return layers;
    }
  },
  {
    id: 'form', cat: 'forms', nameAr: 'نموذج تواصل', nameEn: 'Contact form',
    noteAr: '٣ حقول + زر إرسال.',
    noteEn: 'Three fields and a submit button.',
    build(doc) {
      const m = M(doc);
      const w = Math.round(doc.width * 0.5);
      const fieldH = Math.round(doc.height * 0.06);
      const gap = Math.round(doc.height * 0.02);
      const layers = [];
      ['الاسم', 'البريد', 'الرسالة'].forEach((label, i) => {
        layers.push({ type: 'shape', name: `نموذج — ${label}`, shape: 'rect', fill: '#1d2939', radius: 10, x: m, y: m + i * (fieldH + gap), w, h: fieldH });
        layers.push({ type: 'text', name: `نموذج — نص ${label}`, text: label, size: Math.round(doc.width * 0.014), color: '#98a2b3', x: m + 12, y: m + i * (fieldH + gap) + Math.round(fieldH * 0.3), w: w - 24, h: Math.round(fieldH * 0.5) });
      });
      layers.push({ type: 'shape', name: 'نموذج — إرسال', shape: 'rect', fill: '#e8b464', radius: 10, x: m, y: m + 3 * (fieldH + gap), w: Math.round(w * 0.4), h: fieldH });
      return layers;
    }
  },
  {
    id: 'gallery', cat: 'layout', nameAr: 'شبكة صور', nameEn: 'Image grid',
    noteAr: '٤ مربعات ٢×٢ لصور.',
    noteEn: 'A 2×2 grid of image placeholders.',
    build(doc) {
      const m = M(doc);
      const cell = Math.round((doc.width - m * 3) / 2);
      const layers = [];
      for (let i = 0; i < 4; i += 1) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        layers.push({ type: 'shape', name: `شبكة — ${i + 1}`, shape: 'rect', fill: '#344054', radius: 12, x: m + col * (cell + m), y: m + row * (cell + m), w: cell, h: cell });
      }
      return layers;
    }
  },
  {
    id: 'footer', cat: 'navigation', nameAr: 'تذييل', nameEn: 'Footer',
    noteAr: 'شريط سفلي + سطر حقوق.',
    noteEn: 'Bottom bar with a rights line.',
    build(doc) {
      const m = M(doc);
      const h = Math.round(doc.height * 0.1);
      return [
        { type: 'shape', name: 'تذييل — شريط', shape: 'rect', fill: '#111827', radius: 0, x: 0, y: doc.height - h, w: doc.width, h },
        { type: 'text', name: 'تذييل — حقوق', text: '© 2026 كل الحقوق محفوظة', size: Math.round(doc.width * 0.012), color: '#98a2b3', x: m, y: doc.height - h + Math.round(h * 0.35), w: doc.width - m * 2, h: Math.round(h * 0.4) }
      ];
    }
  }
];

export const patternById = (id) => PATTERNS.find((p) => p.id === id) || null;

// Insert the pattern as real layers. One commit, so one undo takes the whole pattern back.
export function insertPattern(store, id) {
  const pattern = patternById(id);
  if (!pattern || !store?.doc) return { ok: false, reason: 'noPattern' };
  const specs = pattern.build(store.doc);
  const before = store.doc.layers.length;
  const added = [];
  // Built straight into the document with one commit at the end: store.addLayer commits per layer,
  // and that left the pattern spread over several history steps — one undo took back nothing.
  for (const spec of specs) {
    const layer = spec.type === 'text'
      ? createTextLayer(store.doc, spec)
      : createShapeLayer(store.doc, spec);
    layer.name = uniqueName(store.doc, spec.name);
    addLayer(store.doc, layer);
    added.push({ id: layer.id, name: layer.name });
  }
  store.commit('insert-pattern', { coalesce: false });
  return { ok: true, added: added.length, layers: added, pattern: pattern.id, before, after: store.doc.layers.length };
}

// A miniature of the pattern drawn through the same layer builders and the same flatten path as the
// real insert — so the card shows what the pattern looks like before it is pressed, not a stock image.
export function previewPattern(store, id, maxW = 220) {
  const pattern = patternById(id);
  if (!pattern || !store?.doc) return null;
  const doc = store.doc;
  try {
    const specs = pattern.build(doc);
    const made = [];
    const temp = { ...doc, layers: [] };
    for (const spec of specs) {
      const layer = spec.type === 'text' ? createTextLayer(temp, spec) : createShapeLayer(temp, spec);
      addLayer(temp, layer);
      made.push(layer);
    }
    // Crop to the pattern itself, not the whole document: a hero band on a 1080-tall canvas would
    // otherwise be a stamp in the corner of a mostly empty miniature.
    const x0 = Math.max(0, Math.floor(Math.min(...made.map((l) => l.x))));
    const y0 = Math.max(0, Math.floor(Math.min(...made.map((l) => l.y))));
    const x1 = Math.ceil(Math.max(...made.map((l) => l.x + l.w)));
    const y1 = Math.ceil(Math.max(...made.map((l) => l.y + l.h)));
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const shifted = made.map((l) => ({ ...l, x: l.x - x0, y: l.y - y0 }));
    const area = { ...temp, width: w, height: h, layers: shifted, background: 'transparent', backgroundColor: 'transparent' };
    const canvas = flatten(area, { opaque: false, scale: Math.min(1, maxW / w) });
    return canvas ? { canvas, w, h } : null;
  } catch { return null; }
}
