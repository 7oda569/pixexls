// Analysis runner — the part that touches the page. It flattens the design once at a bounded
// size, hands the pixels to the pure engine, and keeps a cache so opening the panel twice costs
// nothing. Everything yields between phases so a large design never freezes the editor.
import { flatten } from './export-engine.js';
import { analyzeDesign } from './design-analysis.js';

const MAX_SIDE = 1024;      // pixel analysis at this size is enough and stays fast
const cache = new Map();    // key → result

export function analysisKey(doc) {
  if (!doc) return '';
  const layers = (doc.layers || []).map((l) => `${l.id}:${l.rev || 0}:${l.visible !== false ? 1 : 0}:${l.x},${l.y},${l.w},${l.h}`).join('|');
  return `${doc.width}x${doc.height}|${doc.background}|${doc.backgroundColor}|${layers}`;
}

export function clearAnalysisCache() {
  cache.clear();
}

const yieldToUi = () => new Promise((r) => setTimeout(r, 0));

export async function runAnalysis(doc, { force = false, onProgress = null } = {}) {
  if (!doc) return { ok: false, reason: 'noDoc' };
  const key = analysisKey(doc);
  if (!force && cache.has(key)) {
    return { ok: true, cached: true, ...cache.get(key) };
  }
  const started = Date.now();
  const scale = Math.min(1, MAX_SIDE / Math.max(doc.width, doc.height));
  onProgress && onProgress('render');
  await yieldToUi();

  let image = null;
  let renderMs = 0;
  try {
    const t0 = Date.now();
    const canvas = flatten(doc, { scale, opaque: false });
    const ctx = canvas.getContext('2d');
    image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    renderMs = Date.now() - t0;
  } catch (err) {
    // A canvas that cannot be read (huge design, lost context) still leaves the geometry usable.
    image = null;
  }
  onProgress && onProgress('analyse');
  await yieldToUi();

  const result = analyzeDesign({ doc, image });
  const payload = {
    result,
    tookMs: Date.now() - started,
    renderMs,
    pixels: image ? { width: image.width, height: image.height, scale: Math.round(scale * 100) / 100 } : null,
    at: Date.now()
  };
  cache.set(key, payload);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  onProgress && onProgress('done');
  return { ok: true, cached: false, ...payload };
}

// A small map of the design with the empty regions drawn on top — the panel shows this instead of
// painting on the real canvas, so the document itself is never touched by a read-only feature.
export function gapMapDataUrl(result, doc, max = 220) {
  if (!result || !result.negative || !doc) return '';
  const ratio = Math.min(max / doc.width, max / doc.height);
  const w = Math.max(1, Math.round(doc.width * ratio));
  const h = Math.max(1, Math.round(doc.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15120f';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  for (const box of result.geometry?.boxes || []) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(box.x * ratio, box.y * ratio, Math.max(1, box.w * ratio), Math.max(1, box.h * ratio));
  }
  const colors = ['#7c5cff', '#2fbf71', '#f2b134', '#e2574c', '#38b6ff', '#b46cff'];
  (result.negative?.regions || []).forEach((r, i) => {
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x * ratio, r.y * ratio, Math.max(1, r.w * ratio), Math.max(1, r.h * ratio));
    ctx.fillStyle = `${colors[i % colors.length]}22`;
    ctx.fillRect(r.x * ratio, r.y * ratio, Math.max(1, r.w * ratio), Math.max(1, r.h * ratio));
  });
  return canvas.toDataURL('image/png');
}

export function reportText(result, doc, meta = {}) {
  if (!result) return '';
  const L = [];
  L.push(`# تقرير تحليل التصميم — ${doc?.name || 'بدون اسم'}`);
  L.push('');
  L.push(`- المقاس: ${doc?.width}×${doc?.height} · النسبة ${result.geometry?.size.ratio} · ${result.geometry?.size.orientation}`);
  L.push(`- الطبقات: ${result.geometry?.counts.layers} (نصوص ${result.geometry?.counts.texts} · أشكال ${result.geometry?.counts.shapes} · صور ${result.geometry?.counts.images} · مسارات ${result.geometry?.counts.paths})`);
  L.push(`- زمن التحليل: ${meta.tookMs || 0}ms (رسم ${meta.renderMs || 0}ms) · نسخة التحليل ${result.version}`);
  if (result.colors) {
    L.push('', '## الألوان');
    for (const c of result.colors.colors) {
      L.push(`- ${c.hex} · RGB ${c.rgb.join(',')} · HSL ${c.hsl.h}° ${c.hsl.s}% ${c.hsl.l}% · CMYK ${c.cmyk.c}/${c.cmyk.m}/${c.cmyk.y}/${c.cmyk.k} · تغطية ${(c.share * 100).toFixed(1)}%`);
    }
    L.push(`- تباين أقصى مع الخلفية ${result.colors.contrast.max}:1 · أقل ${result.colors.contrast.min}:1`);
  }
  if (result.geometry) {
    const g = result.geometry;
    L.push('', '## الهندسة');
    L.push(`- الهوامش: يسار ${g.margins.left} · أعلى ${g.margins.top} · يمين ${g.margins.right} · أسفل ${g.margins.bottom}`);
    L.push(`- التوازن: أفقي ${g.balance.horizontal} · رأسي ${g.balance.vertical} (٠ = في النص)`);
    L.push(`- محاذاة يسار: ${g.alignments.left.length} مجموعة · وسط أفقي: ${g.alignments.centreX.length} · أعلى: ${g.alignments.top.length}`);
    L.push(`- نقاط على خطوط التثليث: ${g.grid.thirdsHits} · على النسبة الذهبية: ${g.grid.goldenHits}`);
    if (g.gaps.length) L.push(`- مسافات أفقية: ${g.gaps.map((x) => x.gap).join(' · ')}px`);
  }
  if (result.negative) {
    L.push('', '## الفراغات');
    L.push(`- تغطية الفراغات: ${(result.negative.coverage * 100).toFixed(1)}% · عدد المناطق الكبيرة: ${result.negative.regions.length}`);
    for (const r of result.negative.regions) {
      L.push(`- ${r.id}: x ${r.x} y ${r.y} · ${r.w}×${r.h} · مساحة ${r.area}px² · شكل ${r.shape} · ثقة ${r.confidence}`);
    }
  }
  L.push('', '> كل رقم هنا مقاس من التصميم نفسه. مفيش أي رفع لأي خدمة خارجية.');
  return L.join('\n');
}
