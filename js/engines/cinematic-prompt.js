// Prompt builder and direction scoring (cinematic studio, part 4). Two honest pieces:
//
//   buildPrompt  turns a direction into text a model can use, in the shape the chosen provider expects,
//                with the negative constraints that provider supports and one line per decision saying
//                WHY it is in the prompt. It never claims an image was made.
//   scoreDirection  grades a direction on twelve criteria by reading what the direction DECLARES —
//                its composition, focal point, palette, lighting, typography. It has not seen an image,
//                and it says so. A number here is a structural reading, not a verdict on art.
//
// No model, no key, nothing leaves the device.

import { formatById, genreById } from './cinematic-knowledge.js';

// What each provider actually accepts. Kept small on purpose: a wrong assumption here becomes a broken
// request later, so an unknown provider gets the conservative shape.
export const PROVIDERS = {
  pollinations: { id: 'pollinations', ar: 'Pollinations (بلا مفتاح)', en: 'Pollinations (keyless)', maxChars: 900, negative: true, style: 'plain' },
  'flux-schnell': { id: 'flux-schnell', ar: 'Cloudflare flux-schnell', en: 'Cloudflare flux-schnell', maxChars: 700, negative: false, style: 'plain' },
  generic: { id: 'generic', ar: 'عام', en: 'Generic', maxChars: 800, negative: true, style: 'plain' }
};

const EN = {
  'hero-subject': 'single hero subject centred, eye-level camera, subject separated from the background by shadow',
  'symbol-teaser': 'one small symbolic object in a large empty field, extreme negative space, nothing else in frame',
  'environment-scale': 'wide establishing environment, tiny figure in the lower third, layered depth',
  'type-hero': 'typography as the image, one huge word, generous empty space around it',
  'duotone-split': 'two-colour split composition, subject on the dividing line'
};

// A model reads English best, and half-Arabic prompts come out as noise. Anything that is mostly Arabic
// is replaced by the English phrase that means the same thing, and the reason line says so — the person
// still sees their own wording in the direction itself.
const latinOr = (value, fallback) => {
  const text = String(value || '');
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  return letters >= Math.max(3, text.length * 0.5) ? text : fallback;
};

export function buildPrompt(direction, { provider = 'pollinations', formatId = null, genreId = null } = {}) {
  if (!direction || !direction.strategy) return { ok: false, reason: 'noDirection' };
  const p = PROVIDERS[provider] || PROVIDERS.generic;
  const genre = genreId ? genreById(genreId) : null;
  const format = formatId ? formatById(formatId) : null;
  const parts = [];
  const why = [];
  const add = (text, reason) => { if (text) { parts.push(text); why.push(reason); } };

  add(EN[direction.strategy], `التكوين: ${direction.composition}`);
  add(direction.focalPoint ? `focal point on the ${latinOr(direction.focalPoint, 'main subject')}` : '', 'نقطة التركيز من الاتجاه');
  add(direction.palette ? `colour palette: ${latinOr(direction.palette, genre ? `${genre.en.toLowerCase()} palette` : 'restrained palette')}` : '', 'البالِت من الاتجاه (أو من مرجعك)');
  add(direction.lighting ? `lighting: ${latinOr(direction.lighting, genre ? `${genre.en.toLowerCase()} lighting` : 'single strong light source')}` : '', 'الإضاءة من الاتجاه (أو من مرجعك)');
  add(direction.typography ? `typography: ${latinOr(direction.typography, 'one dominant headline, generous spacing')}` : '', 'التايبوغرافي — بطل الكادر عندك');
  add(genre ? `${genre.en.toLowerCase()} mood` : '', 'مزاج الجانر');
  add(format ? `${format.en.toLowerCase()} layout` : '', 'تخطيط الصيغة');

  let prompt = parts.join(', ');
  if (prompt.length > p.maxChars) prompt = prompt.slice(0, p.maxChars).replace(/,\s*[^,]*$/, '');

  // Only what the provider supports: a negative prompt sent to a model that ignores it is noise.
  const negatives = p.negative
    ? ['text artifacts', 'watermark', 'extra limbs', 'cluttered background', 'low contrast blur']
    : [];

  return {
    ok: true,
    provider: p.id,
    prompt,
    negative: negatives.join(', '),
    negativesSupported: p.negative,
    chars: prompt.length,
    maxChars: p.maxChars,
    why,
    note: 'البرومبت جاهز — بس مفيش موديل متوصل، فمفيش صورة اتولدت. محتاج مفتاح مجاني من الإعدادات.'
  };
}

// Twelve criteria. Each one reads something the direction actually declares; where it declares nothing,
// the score says so instead of inventing a number.
export function scoreDirection(direction, { genreId = null, weights = [] } = {}) {
  if (!direction || !direction.strategy) return { ok: false, reason: 'noDirection' };
  const genre = genreId ? genreById(genreId) : null;
  const taste = new Map(weights.map((w) => [w.principle, w.share]));
  const has = (v) => !!v && String(v).trim().length > 2;
  const tasteBoost = (tag) => Math.round((taste.get(tag) || 0) * 120);

  const rows = [
    { id: 'idea-originality', ar: 'أصالة الفكرة', score: has(direction.metaphor) ? 60 + tasteBoost('composition') : 40, why: has(direction.metaphor) ? 'الاتجاه بيقول ميتافور مش وصف' : 'مفيش ميتافور — الفكرة وصفية' },
    { id: 'story-clarity', ar: 'وضوح الحكاية', score: has(direction.idea) ? 65 + tasteBoost('hierarchy') : 35, why: has(direction.idea) ? 'الفكرة مكتوبة في سطر' : 'الفكرة مش محددة' },
    { id: 'composition', ar: 'التكوين', score: has(direction.composition) ? 70 + tasteBoost('composition') : 30, why: has(direction.composition) ? direction.composition.slice(0, 60) : 'مفيش تكوين محدد' },
    { id: 'focal-point', ar: 'نقطة التركيز', score: has(direction.focalPoint) ? 75 + tasteBoost('focal-point') : 30, why: has(direction.focalPoint) ? `التركيز على ${direction.focalPoint}` : 'مفيش نقطة تركيز' },
    { id: 'emotion', ar: 'الأثر العاطفي', score: has(direction.emotion) ? 70 : 40, why: has(direction.emotion) ? direction.emotion.slice(0, 60) : 'مفيش مزاج محدد' },
    { id: 'character-consistency', ar: 'اتساق الشخصية', score: (direction.leansOn || []).includes('character') || (direction.leansOn || []).includes('face') ? 80 : 45, why: (direction.leansOn || []).some((r) => r === 'character' || r === 'face') ? 'فيه مرجع شخصية/وش' : 'مفيش مرجع شخصية — الاتساق مش مضمون' },
    { id: 'lighting', ar: 'الإضاءة', score: has(direction.lighting) ? 70 + tasteBoost('lighting') : 35, why: has(direction.lighting) ? direction.lighting.slice(0, 60) : 'مفيش إضاءة محددة' },
    { id: 'colour-harmony', ar: 'التناغم اللوني', score: has(direction.palette) ? 70 + tasteBoost('color') : 35, why: has(direction.palette) ? direction.palette.slice(0, 60) : 'مفيش بالِت' },
    { id: 'typography', ar: 'التايبوغرافي', score: has(direction.typography) ? 75 + tasteBoost('typography') : 30, why: has(direction.typography) ? direction.typography.slice(0, 60) : 'مفيش تايبوغرافي' },
    { id: 'genre-fit', ar: 'ملاءمة الجانر', score: genre ? 70 : 50, why: genre ? `الجانر ${genre.ar} بلغته` : 'مفيش جانر متحدد' },
    { id: 'prompt-fidelity', ar: 'الالتزام بالبرومبت', score: 60, why: 'بيتقاس بعد التوليد — مفيش صورة لسه' },
    { id: 'balance', ar: 'التوازن', score: has(direction.characterPlacement) ? 65 + tasteBoost('balance') : 40, why: has(direction.characterPlacement) ? direction.characterPlacement : 'مفيش توزيع محدد' }
  ].map((r) => ({ ...r, score: Math.max(0, Math.min(100, Math.round(r.score))) }));

  const overall = Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length);
  return {
    ok: true,
    criteria: rows,
    overall,
    // The line that has to travel with every number this produces.
    disclaimer: 'ده تقييم بنيوي للاتجاه اللي مكتوب — مش حكم على صورة، ومش حقيقة موضوعية. الحكم الفني بيفضل لصاحب التصميم.',
    notMeasured: rows.filter((r) => r.id === 'prompt-fidelity').map((r) => r.ar)
  };
}
