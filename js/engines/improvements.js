// Improvement suggestions and result review (reqs 24 and 25) — the analysis has to end in a decision.
// Every suggestion carries the number that justifies it and an action that really changes the
// document; after applying, the same measurements run again so the person sees before → after, and
// one undo (or the panel's own revert) takes it back.
import { analyseImage } from './colour-analysis.js';
import { flatten } from './export-engine.js';

export function measureDesign(store) {
  if (!store?.doc) return { ok: false, reason: 'noDoc' };
  const canvas = flatten(store.doc, { opaque: false });
  const a = analyseImage(canvas, { paletteSize: 6 });
  if (!a.ok) return a;
  // The bottom layer that covers the whole canvas is the backdrop, not artwork: adjusting it changes
  // the paper under the design, and the panel must never aim there.
  const all = (store.doc.layers || []).filter((l) => l.visible);
  const area = store.doc.width * store.doc.height;
  const covers = (l) => area > 0 && (l.w * l.h) / area >= 0.9;
  const bottom = all[0];
  const art = all.filter((l) => l !== bottom || !covers(l));
  const textLayers = art.filter((l) => l.type === 'text');
  const imageLayer = [...art].reverse().find((l) => (l.type === 'raster' || l.type === 'image') && l.canvas !== undefined) || null;
  return { ...a, textLayers, imageLayer, canvas };
}

// The measurements a suggestion can be built on, in one shape, so before/after compare like with like.
export function metricSnapshot(m) {
  if (!m || !m.ok) return null;
  return {
    closestContrast: m.contrast?.closest?.contrast ?? null,
    range: m.contrast?.range ?? null,
    shadows: m.lighting.shadows,
    midtones: m.lighting.midtones,
    highlights: m.lighting.highlights,
    temperature: m.temperature,
    saturation: m.saturation,
    harmony: m.harmony,
    colours: m.palette.length
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Each suggestion: what the number says, what to do about it, and the action that does it.
export function suggestImprovements(store) {
  const m = measureDesign(store);
  if (!m || !m.ok) return { ok: false, reason: m?.reason || 'analysis' };
  const out = [];
  const layer = m.imageLayer;
  const textLayer = m.textLayers[0];

  const setAdjust = (target, patch) => {
    const fresh = (store.doc.layers || []).find((l) => l.id === target.id) || target;
    const next = { ...(fresh.adjust || {}), ...patch };
    fresh.adjust = next;
    if (typeof store.updateLayer === 'function') store.updateLayer(fresh.id, { adjust: next }, { label: 'improvement', coalesce: false });
    else store.commit('improvement');
    return next;
  };
  const adjust = (patch, label) => {
    if (!layer) return null;
    return () => {
      setAdjust(layer, patch);
      return { ok: true, target: layer.name || layer.id, label };
    };
  };

  // Luminance spread across the palette: with no spread there is nothing for a contrast push to
  // stretch, so the honest action there is a gradient (which really adds light and shadow).
  const lums = m.palette.map((p) => {
    const c = p.hex.replace('#', '');
    const r = parseInt(c.slice(0, 2), 16) / 255, g = parseInt(c.slice(2, 4), 16) / 255, b = parseInt(c.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  const spread = lums.length > 1 ? Math.max(...lums) - Math.min(...lums) : 0;

  // A design whose mass sits in the mid band has no light or shadow to read as depth, and a contrast
  // push pivots at mid grey — it cannot move a design that lives there. A gradient can, and does, so
  // that is the action offered: it is the one that measurably changes what the person sees.
  if (m.lighting.midtones >= 80 || spread < 0.1) {
    out.push({
      id: 'flat-lighting',
      severity: 'medium',
      titleAr: `الإضاءة مسطّحة: ظل ${m.lighting.shadows}% · وسط ${m.lighting.midtones}% · ضوء ${m.lighting.highlights}%`,
      titleEn: `Flat lighting: shadow ${m.lighting.shadows}% · mid ${m.lighting.midtones}% · highlight ${m.lighting.highlights}%`,
      whyAr: `${m.lighting.midtones}% من التصميم في الدرجة الوسطى، وفرق السطوع بين ألوانك ${Math.round(spread * 100)}% — زيادة التباين بتحافظ على النقطة الوسطى زي ما هي، فمش بتعمل عمق. التدرّج هو اللي بيضيف ضوء وظل فعلًا.`,
      whyEn: `${m.lighting.midtones}% of the design sits in the mid band and your colours differ by ${Math.round(spread * 100)}% in brightness — a contrast push pivots at mid grey and leaves it there, so it adds no depth. A gradient really adds light and shadow.`,
      actionAr: 'أضف تدرّج ضوء على الطبقة',
      actionEn: 'Add a light gradient to the layer',
      apply: layer ? () => {
        const fresh = (store.doc.layers || []).find((l) => l.id === layer.id) || layer;
        const tint = { type: 'linear', angle: 90, from: '#000000', to: '#ffffff', strength: 75 };
        fresh.gradientTint = tint;
        if (typeof store.updateLayer === 'function') store.updateLayer(fresh.id, { gradientTint: tint }, { label: 'improvement-gradient', coalesce: false });
        else store.commit('improvement');
        return { ok: true, target: layer.name || layer.id, label: 'gradient' };
      } : null
    });
  }

  if (Math.abs(m.temperature) >= 60) {
    const warm = m.temperature > 0;
    out.push({
      id: 'temperature',
      severity: 'low',
      titleAr: `التصميم ${warm ? 'دافي' : 'بارد'} جدًا (${m.temperature})`,
      titleEn: `The design is very ${warm ? 'warm' : 'cool'} (${m.temperature})`,
      whyAr: `الحرارة ${m.temperature} من ٢٥٥ — ${warm ? 'الأحمر غالب على الأزرق' : 'الأزرق غالب على الأحمر'}، وده بيأثر على إحساس التصميم كله.`,
      whyEn: `Temperature ${m.temperature} of 255 — ${warm ? 'red dominates blue' : 'blue dominates red'}, which colours the whole mood.`,
      actionAr: warm ? 'برّد بـ«درجة اللون −١٢»' : 'دفّي بـ«درجة اللون +١٢»',
      actionEn: warm ? 'Cool it with hue −12' : 'Warm it with hue +12',
      apply: adjust({ hue: clamp((layer?.adjust?.hue || 0) + (warm ? -12 : 12), -180, 180) }, 'hue')
    });
  }

  if (m.saturation >= 70) {
    out.push({
      id: 'saturation',
      severity: 'low',
      titleAr: `التشبع عالي: ${m.saturation}%`,
      titleEn: `High saturation: ${m.saturation}%`,
      whyAr: `متوسط التشبع ${m.saturation}% — فوق ٧٠ الألوان بتبدأ تتخانق وتقلّل الإحساس بالجودة.`,
      whyEn: `Average saturation ${m.saturation}% — past 70 colours start to compete and read cheaper.`,
      actionAr: 'قلّل التشبع ١٥',
      actionEn: 'Lower saturation by 15',
      apply: adjust({ saturation: clamp((layer?.adjust?.saturation || 0) - 15, -100, 100) }, 'saturation-15')
    });
  }

  const closest = m.contrast?.closest;
  if (closest && closest.contrast < 3) {
    out.push({
      id: 'close-colours',
      severity: 'high',
      titleAr: `لونين قريبين جدًا: ${closest.a} و${closest.b} (${closest.contrast}:1)`,
      titleEn: `Two colours are too close: ${closest.a} and ${closest.b} (${closest.contrast}:1)`,
      whyAr: `التباين بينهم ${closest.contrast}:1 — تحت ٣:١ اللونين بيتلخبطوا في التمييز، والنص فوقهم بيبقى مش مقروء.`,
      whyEn: `Contrast between them is ${closest.contrast}:1 — under 3:1 they are hard to tell apart, and text on them is unreadable.`,
      actionAr: textLayer ? `لوّن «${textLayer.name || 'النص'}» بأغمق لون في البالِت` : 'مفيش طبقة نص — أضف نص الأول',
      actionEn: textLayer ? `Colour “${textLayer.name || 'text'}” with the darkest palette colour` : 'No text layer — add text first',
      apply: textLayer ? () => {
        const fresh = (store.doc.layers || []).find((l) => l.id === textLayer.id) || textLayer;
        fresh.color = m.contrast.darkest;
        if (typeof store.updateLayer === 'function') store.updateLayer(fresh.id, { color: m.contrast.darkest }, { label: 'improvement', coalesce: false });
        else store.commit('improvement');
        return { ok: true, target: textLayer.name || textLayer.id, label: `text→${m.contrast.darkest}` };
      } : null
    });
  }

  if (m.harmony === 'monochrome' && m.palette.length >= 3) {
    out.push({
      id: 'harmony',
      severity: 'low',
      titleAr: 'الألوان كلها من درجة واحدة',
      titleEn: 'Every colour comes from one hue',
      whyAr: `علاقة الألوان: لون واحد (${m.harmonyDetail}) — ده مقصود ساعات، وساعات بيخلي التصميم باهت.`,
      whyEn: `Hue relationship: monochrome (${m.harmonyDetail}) — sometimes intentional, sometimes it reads flat.`,
      actionAr: 'أضف لون مقابل للبالِت',
      actionEn: 'Add a complementary colour to the palette',
      apply: null,
      note: true
    });
  }

  return { ok: true, suggestions: out.filter((s) => s.apply || s.note), metrics: metricSnapshot(m), analysis: m };
}

// After an action: measure again and say what changed, per metric.
export function reviewChange(before, after) {
  if (!before || !after) return [];
  const rows = [];
  const push = (key, ar, en, unit = '', betterIs = 'up') => {
    const a = before[key];
    const b = after[key];
    if (a === null || a === undefined || b === null || b === undefined) return;
    const delta = Math.round((b - a) * 10) / 10;
    if (delta === 0) return;
    const better = betterIs === 'up' ? delta > 0 : delta < 0;
    rows.push({ key, ar, en, from: a, to: b, delta, unit, better });
  };
  push('closestContrast', 'أقرب لونين', 'Closest two colours', ':1', 'up');
  push('range', 'مدى التباين', 'Contrast range', ':1', 'up');
  push('midtones', 'الدرجة الوسطى', 'Midtones', '%', 'down');
  push('shadows', 'الظل', 'Shadows', '%', 'up');
  push('highlights', 'الضوء', 'Highlights', '%', 'up');
  push('saturation', 'التشبع', 'Saturation', '%', 'down');
  return rows;
}
