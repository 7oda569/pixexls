// Assistant — Arabic commands turned into real measurements, with no model and no key.
// Every answer here is computed from the design itself: fonts, sizes, gaps, colours. When a command
// asks for something we cannot measure, the answer says so instead of inventing a result.

const norm = (t) => String(t || '')
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   // diacritics + tatweel
  .replace(/[أإآ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

// Order matters: the first intent whose pattern matches wins, so specific commands come first.
const INTENTS = [
  { id: 'write', test: /(اكتب|انشئ|انشي|اعمل\s*نص|نص\s*اعلاني|ادكوپي|adcopy|write|copy)/ },
  { id: 'reference', test: /(مرجع|قارن|مقارن|reference|compare)/ },
  { id: 'align', test: /(محاذ|حاذي|رت\\s*ب|نظم|align)/ },
  { id: 'typography', test: /(خطوط|الخط|فونت|حجم\\s*النص|typograph|font)/ },
  { id: 'gaps', test: /(فراغ|فاضي|مساح|negative|whitespace)/ },
  { id: 'layers', test: /(طبقات|طبقه|layers?)/ },
  { id: 'analyse', test: /(حلل|تحليل|افحص\\s*التصميم|تشخيص|analys|diagnos)/ },
  { id: 'help', test: /(مساعده|ساعدني|help|بتعرف|تقدر تعمل)/ }
];

export function parseCommand(text) {
  const t = norm(text);
  if (!t) return { id: 'empty', text: t, confidence: 0 };
  for (const intent of INTENTS) {
    if (intent.test.test(t)) return { id: intent.id, text: t, confidence: 0.9 };
  }
  return { id: 'unknown', text: t, confidence: 0 };
}

export const QUICK_COMMANDS = [
  { ar: 'حلل التصميم', en: 'Analyse the design', id: 'analyse' },
  { ar: 'اعرض الفراغات', en: 'Show the empty space', id: 'gaps' },
  { ar: 'افحص الخطوط', en: 'Check the fonts', id: 'typography' },
  { ar: 'حسّن المحاذاة', en: 'Fix the alignment', id: 'align' },
  { ar: 'قارن بالمرجع', en: 'Compare with the reference', id: 'reference' },
  { ar: 'كام طبقة عندي', en: 'How many layers', id: 'layers' },
  { ar: 'اكتب نص إعلاني', en: 'Write ad copy', id: 'write' }
];

// Typography, measured: what fonts are used, what sizes, and which of those choices cost reading.
export function checkTypography(doc) {
  if (!doc) return { ok: false, reason: 'noDoc' };
  const texts = (doc.layers || []).filter((l) => l.visible !== false && l.type === 'text' && l.text && String(l.text).trim());
  if (!texts.length) return { ok: true, empty: true, families: [], sizes: [], issues: [], verdict: 'مفيش نصوص في التصميم، فمفيش خطوط تتفحص.' };
  const short = Math.min(doc.width, doc.height);
  const fam = new Map();
  for (const t of texts) fam.set(t.font || 'Cairo', (fam.get(t.font || 'Cairo') || 0) + 1);
  const families = [...fam.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const sizes = [...new Set(texts.map((t) => Math.round(t.size || 0)).filter((s) => s > 0))].sort((a, b) => b - a);
  const smallest = texts.reduce((min, t) => (Math.round(t.size || 0) < Math.round(min.size || 0) ? t : min), texts[0]);
  const smallestRatio = Math.round(((Math.round(smallest.size || 0) / short) * 1000)) / 10;
  const issues = [];
  if (families.length > 2) {
    issues.push({ id: 'families', level: 2, text: `فيه ${families.length} خط مختلف (${families.map((f) => f.name).join(' · ')}) — أكتر من خطين بيشتتوا.` });
  }
  if (sizes.length > 5) {
    issues.push({ id: 'scale', level: 1, text: `${sizes.length} مقاس نص مختلف (${sizes.slice(0, 6).join(' · ')}) — ده مش سلم، ده كل مقاس لوحده.` });
  }
  if (smallestRatio < 1.5) {
    issues.push({ id: 'tiny', level: 2, text: `أصغر نص ${Math.round(smallest.size)}px = ${smallestRatio}٪ من ارتفاع التصميم — أقل من ١٫٥٪ وبيضيع على الموبايل.` });
  }
  const noDirection = texts.filter((t) => !t.direction).length;
  if (noDirection) {
    issues.push({ id: 'direction', level: 1, text: `${noDirection} طبقة نص من غير اتجاه محدد — العربي محتاج rtl صريح.` });
  }
  const verdict = issues.length
    ? `الخطوط: ${families.length} خط · ${sizes.length} مقاس · أصغر نص ${Math.round(smallest.size)}px. فيه ${issues.length} حاجة تستاهل مراجعة.`
    : `الخطوط: ${families.length} خط · ${sizes.length} مقاس · أصغر نص ${Math.round(smallest.size)}px (${smallestRatio}٪). مفيش حاجة مقلقة.`;
  return { ok: true, empty: false, families, sizes, smallest: { size: Math.round(smallest.size), ratio: smallestRatio, text: String(smallest.text).slice(0, 40) }, issues, verdict };
}

// Reference comparison: shape, palette, density and contrast, measured against the image the user
// attached. It compares, it does not imitate.
export function compareToReference({ doc, analysis, reference, refAnalysis }) {
  if (!doc) return { ok: false, reason: 'noDoc' };
  if (!reference || !refAnalysis) return { ok: false, reason: 'noReference' };
  if (!analysis || !analysis.geometry) return { ok: false, reason: 'noAnalysis' };
  const mineAspect = doc.width / doc.height;
  const refAspect = refAnalysis.width / refAnalysis.height;
  const aspectGap = Math.abs(mineAspect - refAspect) / refAspect;

  const myColours = ((analysis.colors && analysis.colors.colors) || []).slice(0, 6);
  const refColours = ((refAnalysis.colors && refAnalysis.colors.colors) || []).slice(0, 6);
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 90;
  const shared = myColours.filter((c) => refColours.some((r) => near(c.rgb, r.rgb))).length;
  const paletteShare = myColours.length ? shared / myColours.length : 0;

  const myContent = analysis.negative ? Math.round((1 - analysis.negative.coverage) * 100) : null;
  const refContent = refAnalysis.negative ? Math.round((1 - refAnalysis.negative.coverage) * 100) : null;
  const densityGap = myContent !== null && refContent !== null ? Math.abs(myContent - refContent) : null;

  const myAnchors = analysis.geometry.grid ? analysis.geometry.grid.thirdsHits : 0;
  const myContrast = analysis.colors && analysis.colors.contrast ? analysis.colors.contrast.max : null;
  const refContrast = refAnalysis.colors && refAnalysis.colors.contrast ? refAnalysis.colors.contrast.max : null;

  const parts = [];
  const aspectScore = Math.max(0, 100 - aspectGap * 250);
  const paletteScore = paletteShare * 100;
  const densityScore = densityGap === null ? 70 : Math.max(0, 100 - densityGap * 3);
  const score = Math.round(aspectScore * 0.3 + paletteScore * 0.45 + densityScore * 0.25);
  parts.push(`المقاس: نسبتك ${Math.round(mineAspect * 100) / 100} والمرجع ${Math.round(refAspect * 100) / 100} — فرق ${Math.round(aspectGap * 100)}٪.`);
  parts.push(`الألوان: ${shared} من ${myColours.length} لون عندك قريب من لوحة المرجع (${Math.round(paletteShare * 100)}٪).`);
  if (densityGap !== null) parts.push(`الكثافة: محتواك واخد ${myContent}٪ من اللوحة والمرجع ${refContent}٪ — فرق ${densityGap} نقطة.`);
  parts.push(`التباين: أعلى تباين عندك ${myContrast}:1${refContrast ? ` والمرجع ${refContrast}:1` : ''} · ${myAnchors} عنصر عندك على تقاطعات التثليث.`);
  return {
    ok: true,
    score,
    aspect: { mine: Math.round(mineAspect * 100) / 100, reference: Math.round(refAspect * 100) / 100, gap: Math.round(aspectGap * 100) },
    palette: { shared, mine: myColours.length, share: Math.round(paletteShare * 100) },
    density: { mine: myContent, reference: refContent, gap: densityGap },
    anchors: myAnchors,
    notes: parts,
    honest: 'المقارنة دي أرقام على النسبة واللون والكثافة والتباين — مش حكم على الستايل ولا محاولة تقليد.'
  };
}

// Alignment as a proposal: move each off-grid layer to the nearest column its neighbours agree on.
export function alignmentSuggestion(doc) {
  if (!doc) return null;
  const canvasArea = Math.max(1, doc.width * doc.height);
  // A background is not an element. Moving it off the column it sits on leaves a gap and breaks the
  // design, so the same rule the smart layout uses applies here: the bottom layer of the stack, and
  // anything that covers half the artboard or a full edge-to-edge band, is never proposed for a move.
  const isBackdrop = (l) => {
    const area = (l.w * l.h) / canvasArea;
    if (area >= 0.5) return true;
    if (l.w >= doc.width - 1 && area >= 0.25) return true;
    if (l.h >= doc.height - 1 && area >= 0.25) return true;
    return false;
  };
  const all = (doc.layers || []).filter((l) => l.visible !== false && l.w > 0 && l.h > 0);
  const bottom = all[0] || null; // doc.layers is bottom-first
  const layers = all.filter((l) => l !== bottom && !isBackdrop(l));
  if (layers.length < 3) return null;
  const counts = new Map();
  for (const l of layers) {
    const key = Math.round(l.x / 2) * 2;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const columns = [...counts.entries()].filter(([, n]) => n > 1).map(([x]) => x).sort((a, b) => a - b);
  if (!columns.length) return null;
  const changes = [];
  for (const l of layers) {
    const nearest = columns.reduce((best, x) => (Math.abs(x - l.x) < Math.abs(best - l.x) ? x : best), columns[0]);
    if (Math.abs(nearest - l.x) >= 3) {
      changes.push({ layerId: l.id, before: { x: Math.round(l.x) }, after: { x: Math.round(nearest) } });
    }
  }
  if (!changes.length) return null;
  return {
    id: 'assistant-align',
    kind: 'geometry',
    title: 'حسّن المحاذاة',
    why: `${changes.length} طبقة بعيدة عن أقرب عمود مشترك (${columns.join(' · ')}px) — المحاذاة بتخلي العين تمشي على خط واحد.`,
    confidence: 0.8,
    changes: changes.slice(0, 10)
  };
}
