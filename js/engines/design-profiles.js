// Specialist design engines (reqs 68–74) — one engine per kind of design, each a real spec: the canvas
// it is made on, its safe margins, its bleed, and the rules that can be measured on it. Applying a
// profile changes the document (size, margins, bleed); the audit reports what breaks its rules, with
// numbers, so the engine is a working constraint and not a label on a menu.
const MM_PER_INCH = 25.4;

export const PROFILES = [
  {
    id: 'document', req: 68, nameAr: 'تصميم مستندات', nameEn: 'Document design',
    width: 2480, height: 3508, unit: 'px', dpi: 300, margins: 200, bleed: 0,
    noteAr: 'A4 بالبكسل عند ٣٠٠dpi — هوامش ٢٠٠px (١٧مم) للقراءة المريحة.',
    noteEn: 'A4 in pixels at 300dpi — 200px (17mm) margins for comfortable reading.'
  },
  {
    id: 'print', req: 69, nameAr: 'تصميم مطبوع', nameEn: 'Print design',
    width: 2480, height: 3508, unit: 'px', dpi: 300, margins: 236, bleed: 118,
    noteAr: 'A4 + بليد ١٠مم (١١٨px) + هامش أمان ٢٠مم — أقل حاجة للمطبعة.',
    noteEn: 'A4 + 10mm bleed (118px) + 20mm safety margin — the print shop minimum.'
  },
  {
    id: 'logo', req: 70, nameAr: 'تصميم شعار', nameEn: 'Logo design',
    width: 1024, height: 1024, unit: 'px', dpi: 72, margins: 64, bleed: 0,
    noteAr: 'مربع ١٠٢٤px وهامش ٦٤px (٦٫٢٥٪) — المساحة الحرة حوالين الشعار.',
    noteEn: '1024px square with a 64px (6.25%) margin — the clear space around the mark.'
  },
  {
    id: 'product', req: 71, nameAr: 'تصميم منتج', nameEn: 'Product design',
    width: 1600, height: 1600, unit: 'px', dpi: 72, margins: 80, bleed: 0,
    noteAr: 'مربع ١٦٠٠px — مقاس سوق المتاجر، وهامش ٥٪ للنص.',
    noteEn: '1600px square — the marketplace size, with a 5% text margin.'
  },
  {
    id: 'web', req: 72, nameAr: 'تصميم ويب', nameEn: 'Web design',
    width: 1440, height: 1024, unit: 'px', dpi: 72, margins: 80, bleed: 0,
    noteAr: '١٤٤٠×١٠٢٤ مع هامش ٨٠px — شبكة محتوى ١٢٨٠px جوّاه.',
    noteEn: '1440×1024 with an 80px margin — a 1280px content grid inside.'
  },
  {
    id: 'app', req: 73, nameAr: 'تصميم تطبيق', nameEn: 'App design',
    width: 390, height: 844, unit: 'px', dpi: 72, margins: 16, bleed: 0,
    noteAr: '٣٩٠×٨٤٤ (مقاس آيفون) وهامش ١٦px — الشاشة اللي بتتصمم عليها فعلًا.',
    noteEn: '390×844 (iPhone size) with a 16px margin — the screen the design really lands on.'
  },
  {
    id: 'technical', req: 74, nameAr: 'رسم فني', nameEn: 'Technical drawing',
    width: 3508, height: 2480, unit: 'px', dpi: 300, margins: 300, bleed: 0,
    noteAr: 'A3 أفقي عند ٣٠٠dpi وهامش ٣٠٠px — مساحة الأبعاد والملاحظات.',
    noteEn: 'A3 landscape at 300dpi with a 300px margin — room for dimensions and notes.'
  }
];

export const profileById = (id) => PROFILES.find((p) => p.id === id) || null;

export function applyProfile(store, id) {
  const p = profileById(id);
  if (!p || !store?.doc) return { ok: false, reason: 'noProfile' };
  const before = { width: store.doc.width, height: store.doc.height };
  store.doc.width = p.width;
  store.doc.height = p.height;
  store.doc.margins = { top: p.margins, right: p.margins, bottom: p.margins, left: p.margins };
  store.doc.bleed = p.bleed ? { top: p.bleed, right: p.bleed, bottom: p.bleed, left: p.bleed } : { top: 0, right: 0, bottom: 0, left: 0 };
  store.doc.profile = p.id;
  store.commit('design-profile', { coalesce: false });
  return { ok: true, before, after: { width: p.width, height: p.height }, margins: p.margins, bleed: p.bleed };
}

// The rules that can be measured on this profile, each with its number.
export function auditProfile(doc, id) {
  const p = profileById(id);
  if (!p || !doc) return { ok: false, reason: 'noProfile' };
  const layers = (doc.layers || []).filter((l) => l.visible !== false);
  const area = (doc.width || 0) * (doc.height || 0);
  const bottom = layers[0];
  const paper = bottom && area && (bottom.w * bottom.h) / area >= 0.9 ? bottom : null;
  const art = layers.filter((l) => l !== paper);
  const m = p.margins;
  const inside = art.filter((l) => l.x >= m && l.y >= m && l.x + l.w <= doc.width - m && l.y + l.h <= doc.height - m);
  const outside = art.filter((l) => !inside.includes(l)).map((l) => {
    const over = Math.max(m - l.x, m - l.y, (l.x + l.w) - (doc.width - m), (l.y + l.h) - (doc.height - m), 0);
    return { id: l.id, name: l.name, over: Math.round(over) };
  });
  const tiny = art.filter((l) => l.type === 'text' && (l.size || 0) < 12).map((l) => ({ id: l.id, name: l.name, size: Math.round(l.size) }));
  const sizeMatches = doc.width === p.width && doc.height === p.height;
  const bleedSet = (doc.bleed?.top || 0) === p.bleed;
  const inchesW = p.width / p.dpi;
  return {
    ok: true,
    profile: p,
    sizeMatches,
    bleedSet,
    marginsSet: doc.margins?.left === m,
    inches: Math.round(inchesW * 100) / 100,
    artLayers: art.length,
    insideMargins: inside.length,
    outside,
    tiny
  };
}
