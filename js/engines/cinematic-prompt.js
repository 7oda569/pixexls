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
import { lintPrompt, PACK } from './prompt-builder.js';

// The seven sections the reference guide builds a prompt from, in its own order. Every generated prompt
// is assembled section by section so a missing one is visible, not buried in a comma run.
export const SECTIONS = [
  { key: 'medium', ar: 'نوع التصميم والأسلوب' },
  { key: 'subject', ar: 'الموضوع والوضعية' },
  { key: 'composition', ar: 'التكوين والفراغ' },
  { key: 'background', ar: 'الخلفية والعمق' },
  { key: 'lighting', ar: 'الإضاءة والألوان' },
  { key: 'texture', ar: 'الخامات والكاميرا' },
  { key: 'constraints', ar: 'القيود والمقاس' }
];

// The aspect ratio each format is actually built at. A poster is not square and a story is not wide;
// asking a model for the wrong shape is the quietest way to get an unusable image.
export const FORMAT_RATIO = {
  'film-poster': '2:3 vertical',
  'series-key-art': '2:3 vertical',
  'character-poster': '2:3 vertical',
  teaser: '16:9 horizontal',
  'season-poster': '2:3 vertical',
  'episode-still': '16:9 horizontal',
  campaign: '4:5 vertical',
  'social-poster': '1:1 square',
  storyboard: '16:9 horizontal',
  'concept-art': '16:9 horizontal',
  'character-sheet': '1:1 square',
  'title-card': '16:9 horizontal'
};

// What must not appear, per format. The base set is the guide's own; the extra line is what that
// format actually suffers from — a poster with invented credits, a story with a cropped face.
const BASE_EXCLUSIONS = ['no random text', 'no watermark', 'no messy borders'];
const FORMAT_EXCLUSIONS = {
  'film-poster': ['no invented credits', 'no extra title lines'],
  'series-key-art': ['no mismatched faces', 'no extra logos'],
  teaser: ['no full title', 'no credits block'],
  'social-poster': ['no small print', 'no stock-photo look'],
  storyboard: ['no shading render', 'no colour grade'],
  'title-card': ['no photographic background', 'no extra letters'],
  campaign: ['no product clutter', 'no conflicting logos'],
  'episode-still': ['no burned-in subtitles', 'no frame border'],
  'character-sheet': ['no background scene', 'no extra poses beyond the grid'],
  'season-poster': ['no season number guessing', 'no cluttered cast'],
  'concept-art': ['no watermark', 'no signature'],
  'character-poster': ['no invented awards', 'no busy background']
};

// Which eye path a format is judged on: Z for advertising, F for information-dense and text-led work.
export const EYE_FLOW = {
  'film-poster': 'Z', 'series-key-art': 'Z', 'character-poster': 'Z', teaser: 'Z', 'season-poster': 'Z',
  campaign: 'Z', 'social-poster': 'Z',
  'episode-still': 'F', storyboard: 'F', 'concept-art': 'F', 'character-sheet': 'F', 'title-card': 'F'
};

export function exclusionsFor(formatId) {
  const extra = FORMAT_EXCLUSIONS[formatId] || [];
  return [...BASE_EXCLUSIONS, ...extra];
}

export function ratioFor(formatId) {
  return FORMAT_RATIO[formatId] || '1:1 square';
}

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
  const why = [];

  const section = (key, text, reason) => {
    if (text) why.push(`${SECTIONS.find((x) => x.key === key).ar}: ${reason}`);
    return { key, ar: SECTIONS.find((x) => x.key === key).ar, text: text || '' };
  };

  const ratio = ratioFor(formatId);
  const exclusions = exclusionsFor(formatId);

  const sections = [
    section('medium', [genre ? `${genre.en.toLowerCase()} mood` : '', format ? `${format.en.toLowerCase()}` : '', direction.medium || ''].filter(Boolean).join(', ') || 'editorial poster photograph', genre ? `الجانر ${genre.ar}` : 'مفيش جانر — نمط عام'),
    section('subject', [latinOr(direction.subject, ''), latinOr(direction.idea, ''), direction.focalPoint ? `focal point on the ${latinOr(direction.focalPoint, 'main subject')}` : ''].filter(Boolean).join(', '), 'الموضوع ونقطة التركيز من الاتجاه'),
    section('composition', [EN[direction.strategy] || '', latinOr(direction.composition, '')].filter(Boolean).join(', '), `التكوين: ${direction.composition || direction.strategy}`),
    section('background', latinOr(direction.background, 'clean uncluttered background, depth separated from the subject'), 'الخلفية والعمق'),
    section('lighting', [
      direction.lighting ? `lighting: ${latinOr(direction.lighting, genre ? `${genre.en.toLowerCase()} lighting` : 'single strong light source')}` : '',
      direction.palette ? `colour palette: ${latinOr(direction.palette, genre ? `${genre.en.toLowerCase()} palette` : 'restrained palette')}` : ''
    ].filter(Boolean).join(', ') || 'single strong light source, restrained palette', 'الإضاءة والبالِت'),
    section('texture', [latinOr(direction.texture, ''), latinOr(direction.typography, direction.typography ? 'one dominant headline, generous spacing' : '')].filter(Boolean).join(', ') || 'matte paper texture, subtle film grain, shallow depth of field', 'الخامات والكاميرا'),
    section('constraints', `${ratio} aspect ratio, ${exclusions.join(', ')}`, `المقاس ${ratio} + الاستبعادات (${exclusions.length})`)
  ];

  let prompt = sections.map((x) => x.text).filter(Boolean).join(', ');
  // The budget comes from the shared pack when the provider entry here does not carry one, so the
  // cinematic path and the prompt-builder path cannot drift apart on what a provider accepts.
  const packProvider = provider === 'pollinations' ? 'pollinations-sana' : 'worker-flux';
  const packBudget = (PACK.promptSkeleton.lengthBudget[packProvider] || [300, 900])[1];
  const limit = Math.min(p.maxChars || packBudget, packBudget);
  if (prompt.length > limit) prompt = prompt.slice(0, limit).replace(/,\s*[^,]*$/, '');
  // One lint, shared with the builder: an Arabic word, a provider budget overrun, a request the model
  // cannot honour. It is reported in `why`, where every other decision in this prompt already lives.
  const lint = lintPrompt(prompt, packProvider);

  // Only what the provider supports: a negative prompt sent to a model that ignores it is noise.
  const negatives = p.negative
    ? ['text artifacts', 'watermark', 'extra limbs', 'cluttered background', 'low contrast blur', ...exclusions.map((e) => e.replace(/^no /, ''))]
    : [];

  return {
    ok: true,
    provider: p.id,
    prompt,
    sections,
    sectionCount: sections.filter((x) => x.text).length,
    ratio,
    exclusions,
    negative: negatives.join(', '),
    negativesSupported: p.negative,
    chars: prompt.length,
    maxChars: limit,
    lint: lint.map((w) => w.ar || w.en || w.id),
    why: why.concat(lint.map((w) => `فحص: ${w.ar || w.en || w.id}`)),
    note: 'البرومبت جاهز — بس مفيش موديل متوصل، فمفيش صورة اتولدت. محتاج مفتاح مجاني من الإعدادات.'
  };
}

// Twelve criteria. Each one reads something the direction actually declares; where it declares nothing,
// the score says so instead of inventing a number.
export function scoreDirection(direction, { genreId = null, formatId = null, weights = [] } = {}) {
  if (!direction || !direction.strategy) return { ok: false, reason: 'noDirection' };
  const genre = genreId ? genreById(genreId) : null;
  const flow = EYE_FLOW[formatId] || 'Z';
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
    // The eye path, not a vague "balance": Z for advertising (start top-left, sweep, land bottom-right
    // on the action), F for information-dense work (two vertical passes with a stop in the middle).
    { id: 'eye-path', ar: flow === 'Z' ? 'مسار العين (Z)' : 'مسار العين (F)', score: has(direction.characterPlacement) ? 65 + tasteBoost('balance') : (flow === 'Z' ? 45 : 50), why: `${flow === 'Z' ? 'Z-flow' : 'F-flow'}: ${has(direction.characterPlacement) ? direction.characterPlacement : (flow === 'Z' ? 'مفيش توزيع محدد — المسار Z متوقع من فوق شمال لتحت يمين' : 'مفيش توزيع محدد — المسار F متوقع بقفلة في النص')}` }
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
