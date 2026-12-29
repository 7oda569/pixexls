// AI that works on the design in front of you, through the free Kilo gateway (no key, no signup).
// Two rules shape this file:
//   1. The numbers come from the canvas, not from the model. Every note the model writes has to
//      point at a measurement this file took (colours, contrast, margins, alignment, hierarchy).
//   2. Every result lands in the document — a palette becomes fills, copy becomes a text layer,
//      a brief becomes a project. Nothing important stays as text in a box.
import { createKilo, BRIEF_SYSTEM_PROMPT } from '../vendor/kilo-client.js';
import { analyzeDesign, contrastRatio } from './design-analysis.js';

let client = null;
export function kilo() {
  if (!client) client = createKilo();
  return client;
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function normalizeHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  return m ? `#${m[1].toUpperCase()}` : '';
}

// ---------- the measurements the model is allowed to talk about ----------
export async function designFacts(store) {
  const { flatten } = await import('./export-engine.js');
  const doc = store.doc;
  const cv = flatten(doc, { scale: 0.4 });
  const ctx = cv.getContext('2d');
  const image = ctx.getImageData(0, 0, cv.width, cv.height);
  const a = analyzeDesign({ doc, image });
  const colors = (a.colors?.colors || []).slice(0, 6).map((c) => ({
    hex: c.hex, share: Math.round((c.share || 0) * 1000) / 10
  }));
  const texts = doc.layers.filter((l) => l.type === 'text' && l.text);
  const sizes = texts.map((l) => Number(l.fontSize) || 0).filter(Boolean).sort((x, y) => y - x);
  const geo = a.geometry || {};
  const facts = {
    canvas: { w: doc.width, h: doc.height, layers: doc.layers.length },
    colors,
    text_layers: texts.length,
    font_sizes: sizes.slice(0, 8),
    margins_px: geo.margins ? {
      left: Math.round(geo.margins.left), top: Math.round(geo.margins.top),
      right: Math.round(geo.margins.right), bottom: Math.round(geo.margins.bottom)
    } : null,
    alignment_groups: (geo.groups ? Object.values(geo.groups).flat() : []).length,
    overlaps: Array.isArray(geo.overlaps) ? geo.overlaps.length : 0,
    balance: geo.balance ? {
      horizontal: Math.round((geo.balance.horizontal || 0) * 100) / 100,
      vertical: Math.round((geo.balance.vertical || 0) * 100) / 100
    } : null,
    negative_space_regions: (a.negative?.regions || []).length,
    // Contrast is computed here, never by the model: it is a formula, not an opinion.
    contrasts: (() => {
      const out = [];
      for (const t of texts.slice(0, 6)) {
        const bg = colors[0];
        if (!bg) continue;
        out.push({
          layer: t.name,
          text: normalizeHex(t.fill || '#FFFFFF') || '#FFFFFF',
          against: bg.hex,
          ratio: contrastRatio(hexToRgb(t.fill || '#FFFFFF'), hexToRgb(bg.hex))
        });
      }
      return out;
    })()
  };
  return { facts, analysis: a, tookMs: a.tookMs };
}

const ANALYSE_SYSTEM = [
  'أنت مدير فني بيصمم مع مصمم موشن على الموبايل. هتوصلك أرقام مقاسة من الكانفس نفسه (ألوان ونسبها، تباين النص، الهوامش، مجموعات المحاذاة، التراكبات، التوازن، المساحات الفاضية).',
  'اكتب ٤ لـ٦ ملاحظات مرقّمة، كل واحدة تبدأ برقم أو نسبة من الأرقام اللي وصلتك — ممنوع أي ملاحظة من غير رقم.',
  'لكل ملاحظة سطر واحد: المشكلة، ثم الإصلاح المقترح. عربي مصري بسيط، من غير مقدمات ولا كلام عام زي «التصميم جميل».',
  'لو رقم كويس (تباين ٤٫٥+، هوامش متساوية) قول إنه كويس في سطر واحد ومتخترعش مشكلة.',
].join('\n');

export async function analyseDesignWithAi(store) {
  const { facts } = await designFacts(store);
  const r = await kilo().chat({
    messages: [
      { role: 'system', content: ANALYSE_SYSTEM },
      { role: 'user', content: `الأرقام المقاسة:\n${JSON.stringify(facts, null, 1)}` }
    ],
    max_tokens: 900,
    temperature: 0.3,
    cacheKey: `analyse:${JSON.stringify(facts)}`
  });
  const notes = String(r.text || '').split('\n').map((s) => s.trim()).filter(Boolean);
  return { notes, facts, model: r.model, ms: r.ms, cached: r.cached };
}

const PALETTE_SYSTEM = [
  'أنت مصمم هوية بصرية. هتوصلك ألوان التصميم الحالية واسمه ومقاسه.',
  'رجّع JSON فقط بالمفاتيح دي: {"palettes":[{"name":string,"colors":[{"hex":"#RRGGBB","role":"base|text|accent|soft"}]}]}',
  '٣ باليتات، كل واحدة ٤ ألوان، كلهم hex صالح. الباليتة الأولى لازم تشتغل مع النص الأبيض أو الأسود بتباين عالي.',
  'ممنوع تكرر ألوان التصميم الحالية زي ما هي: كل باليتة لازم تكون اقتراح جديد ومختلف، وإلا مش هتضيف حاجة.',
  'متكتبش أي شرح برّه الـJSON.',
].join('\n');

export async function suggestPalettes(store) {
  const { facts } = await designFacts(store);
  const r = await kilo().askJSON({
    system: PALETTE_SYSTEM,
    user: JSON.stringify({ canvas: facts.canvas, colors: facts.colors, name: store.doc.name }),
    max_tokens: 900,
    cacheKey: `palette:${JSON.stringify(facts.colors)}:${facts.canvas.w}x${facts.canvas.h}`
  });
  const palettes = (r.data?.palettes || []).slice(0, 3).map((p) => {
    const colors = (p.colors || []).map((c) => normalizeHex(c.hex)).filter(Boolean).slice(0, 4);
    // Contrast is measured here, so "عالي التباين" is a number the user can check.
    const base = colors[0] || '#FFFFFF';
    const text = colors.find((c, i) => i > 0 && contrastRatio(hexToRgb(c), hexToRgb(base)) >= 4.5) || '#FFFFFF';
    return {
      name: String(p.name || 'باليتة').slice(0, 40),
      colors,
      roles: (p.colors || []).map((c) => String(c.role || '')).slice(0, 4),
      textOnBase: text,
      ratio: contrastRatio(hexToRgb(text), hexToRgb(base))
    };
  }).filter((p) => p.colors.length >= 2);
  if (!palettes.length) throw new Error('الرد مجاش فيه باليتات صالحة');
  return { palettes, model: r.meta.model, ms: r.meta.ms, cached: r.meta.cached };
}

const COPY_SYSTEM = [
  'أنت كاتب إعلانات بالعربي المصري. هتوصلك تفاصيل التصميم والموضوع.',
  'رجّع JSON فقط: {"headline":string,"subhead":string,"cta":string}',
  'العنوان ٤ لـ٧ كلمات، السبكهيد سطر واحد، الـCTA فعل قصير. مفيش علامات تنصيص ولا إيموجي.',
].join('\n');

export async function writeCopy(store, topic = '') {
  const { facts } = await designFacts(store);
  const r = await kilo().askJSON({
    system: COPY_SYSTEM,
    user: JSON.stringify({ topic: topic || store.doc.name, canvas: facts.canvas, colors: facts.colors }),
    max_tokens: 800,
    cacheKey: `copy:${topic}:${store.doc.name}:${facts.canvas.w}x${facts.canvas.h}`
  });
  const d = r.data || {};
  if (!d.headline && !d.subhead) throw new Error('الرد مجاش فيه نص صالح');
  return {
    headline: String(d.headline || '').slice(0, 120),
    subhead: String(d.subhead || '').slice(0, 200),
    cta: String(d.cta || '').slice(0, 60),
    model: r.meta.model, ms: r.meta.ms, cached: r.meta.cached
  };
}

// Brief → specs. The shape is the agreed handoff contract, so a brief read here and a brief read
// by the reader tool produce the same object.
export async function readBrief(text) {
  const r = await kilo().askJSON({
    system: BRIEF_SYSTEM_PROMPT,
    user: String(text || '').slice(0, 4000),
    max_tokens: 900,
    cacheKey: `brief:${String(text || '').slice(0, 400)}`
  });
  const d = r.data || {};
  const w = Math.max(16, Math.round(Number(d.width_px) || 1080));
  const h = Math.max(16, Math.round(Number(d.height_px) || 1080));
  return {
    spec: {
      w, h,
      margin_px: Math.max(0, Math.round(Number(d.margin_px) || Math.round(Math.min(w, h) * 0.06))),
      colors: (d.palette || []).map(normalizeHex).filter(Boolean).slice(0, 6),
      headline: String(d.headline || '').slice(0, 140),
      subhead: String(d.subhead || '').slice(0, 200),
      platform: String(d.platform || ''),
      deliverables: Array.isArray(d.deliverables) ? d.deliverables.slice(0, 4) : []
    },
    model: r.meta.model, ms: r.meta.ms, cached: r.meta.cached
  };
}

// ---------- applying a result to the document (the part that makes it useful) ----------
export function applyPalette(store, palette) {
  const colors = (palette?.colors || []).filter(Boolean);
  if (colors.length < 2) return { ok: false, reason: 'emptyPalette' };
  const doc = store.doc;
  doc.background = 'color';
  doc.backgroundColor = colors[0];
  const shapes = doc.layers.filter((l) => (l.type === 'shape' || l.ops?.some((o) => o.type === 'shape')));
  let i = 0;
  for (const l of shapes) {
    const fill = colors[Math.min(colors.length - 1, (i % (colors.length - 1)) + 1)];
    store.updateLayer(l.id, { fill }, { label: 'ai-palette', coalesce: false });
    i += 1;
  }
  const texts = doc.layers.filter((l) => l.type === 'text');
  for (const t of texts) {
    store.updateLayer(t.id, { fill: palette.textOnBase || colors[colors.length - 1] }, { label: 'ai-palette-text', coalesce: false });
  }
  store.commit('ai-palette', { coalesce: false });
  store.bus.emit('doc:changed', doc);
  return { ok: true, colored: shapes.length, texts: texts.length };
}

export function applyCopy(store, copy) {
  const doc = store.doc;
  const margin = Math.round(Math.min(doc.width, doc.height) * 0.08);
  let added = 0;
  const put = (text, size, dy) => {
    if (!text) return;
    const l = store.addLayer('text', { name: text.slice(0, 20) });
    store.updateLayer(l.id, {
      x: margin, y: Math.round(doc.height * dy), w: doc.width - margin * 2, h: Math.round(size * 1.6),
      text, fontSize: size, fill: '#FFFFFF'
    }, { label: 'ai-copy', coalesce: false });
    added += 1;
  };
  put(copy.headline, Math.round(doc.width * 0.085), 0.36);
  put(copy.subhead, Math.round(doc.width * 0.045), 0.52);
  put(copy.cta, Math.round(doc.width * 0.038), 0.66);
  return { ok: added > 0, added };
}

// A brief makes a project: size and palette only. Text stays out of it — the brief gives specs,
// not content, and inventing copy here would be guessing on the user's behalf.
export async function applyBrief(store, spec) {
  const doc = store.newDocument({ name: spec.platform ? `بريف — ${spec.platform}` : 'مشروع من بريف', width: spec.w, height: spec.h });
  doc.background = 'color';
  doc.backgroundColor = spec.colors[0] || '#FFFFFF';
  if (spec.colors[0]) {
    try {
      const pal = await import('./palette.js');
      pal.setPalette?.(spec.colors);
    } catch { /* the palette panel is a bonus */ }
  }
  store.commit('brief-project', { coalesce: false });
  store.bus.emit('doc:changed', doc);
  return { ok: true, w: spec.w, h: spec.h, colors: spec.colors.length };
}
