// Starter templates — real documents built from real layers (text, shapes, paint),
// so everything on the canvas is editable afterwards.
import { createDocument, makeId } from './document-engine.js';
import { createRasterLayer, createTextLayer, createShapeLayer, addLayer } from './layer-engine.js';

function text(doc, opts) {
  const layer = createTextLayer(doc, opts);
  layer.name = opts.name || 'Text';
  return layer;
}

function shape(doc, opts) {
  const layer = createShapeLayer(doc, opts);
  layer.name = opts.name || 'Shape';
  return layer;
}

export const TEMPLATES = [
  {
    id: 'quote-post',
    ar: 'منشور اقتباس',
    en: 'Quote post',
    w: 1080, h: 1080, bg: '#141210',
    build(doc) {
      const layers = [];
      layers.push(shape(doc, { name: 'Accent bar', shape: 'rect', fill: '#e8b464', radius: 6, x: 120, y: 300, w: 12, h: 300 }));
      layers.push(text(doc, { name: 'Quote', text: '«التصميم مش زخرفة… التصميم إن الفكرة توصل.', size: 76, color: '#f4efe8', align: 'right', direction: 'rtl', x: 170, y: 260, w: 790, h: 380 }));
      layers.push(text(doc, { name: 'Author', text: 'محمود حسين', size: 40, color: '#a89a8b', align: 'right', direction: 'rtl', x: 170, y: 700, w: 790, h: 90 }));
      return layers;
    }
  },
  {
    id: 'promo-story',
    ar: 'ستوري إعلان',
    en: 'Promo story',
    w: 1080, h: 1920, bg: '#101a14',
    build(doc) {
      const layers = [];
      layers.push(shape(doc, { name: 'Panel', shape: 'rect', fill: '#17351f', radius: 48, x: 80, y: 520, w: 920, h: 880 }));
      layers.push(text(doc, { name: 'Headline', text: 'خصم ٣٠٪\nعلى كل التصاميم', size: 120, color: '#f4efe8', align: 'center', direction: 'rtl', x: 120, y: 620, w: 840, h: 420 }));
      layers.push(text(doc, { name: 'Sub', text: 'العرض لحد آخر الأسبوع', size: 44, color: '#9fc3a6', align: 'center', direction: 'rtl', x: 120, y: 1080, w: 840, h: 120 }));
      layers.push(shape(doc, { name: 'CTA badge', shape: 'rect', fill: '#7bbf6a', radius: 999, x: 340, y: 1240, w: 400, h: 120 }));
      layers.push(text(doc, { name: 'CTA', text: 'اطلب الآن', size: 48, color: '#0d1a10', align: 'center', direction: 'rtl', x: 340, y: 1240, w: 400, h: 120 }));
      return layers;
    }
  },
  {
    id: 'minimal-square',
    ar: 'بوست بسيط',
    en: 'Minimal post',
    w: 1080, h: 1080, bg: '#f4efe8',
    build(doc) {
      const layers = [];
      layers.push(shape(doc, { name: 'Frame', shape: 'rect', fill: '#f4efe8', stroke: '#231a10', strokeWidth: 6, radius: 0, x: 70, y: 70, w: 940, h: 940 }));
      layers.push(text(doc, { name: 'Title', text: 'عنوان التصميم', size: 92, color: '#231a10', align: 'center', direction: 'rtl', x: 140, y: 420, w: 800, h: 240 }));
      layers.push(text(doc, { name: 'Caption', text: 'سطر توضيحي صغير', size: 42, color: '#6b5c4d', align: 'center', direction: 'rtl', x: 140, y: 660, w: 800, h: 120 }));
      return layers;
    }
  },
  {
    id: 'yt-thumb',
    ar: 'صورة يوتيوب',
    en: 'YouTube thumbnail',
    w: 1280, h: 720, bg: '#12100f',
    build(doc) {
      const layers = [];
      layers.push(shape(doc, { name: 'Accent', shape: 'rect', fill: '#e2635a', radius: 0, x: 0, y: 520, w: 1280, h: 26 }));
      layers.push(text(doc, { name: 'Headline', text: 'سر التصميم\nالاحترافي', size: 110, color: '#ffffff', align: 'right', direction: 'rtl', x: 80, y: 120, w: 1120, h: 380 }));
      return layers;
    }
  }
];

export function buildFromTemplate(template) {
  const doc = createDocument({
    name: template.ar,
    width: template.w,
    height: template.h,
    background: 'color',
    backgroundColor: template.bg
  });
  for (const layer of template.build(doc)) addLayer(doc, layer);
  doc.activeLayerId = doc.layers[doc.layers.length - 1]?.id ?? null;
  return doc;
}

export function templateById(id) {
  return TEMPLATES.find((t) => t.id === id) || null;
}
