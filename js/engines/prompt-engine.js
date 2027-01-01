// Prompt builder — turns an Arabic idea into a full image-generation prompt using
// written rules, with no model and no key. It is deterministic: the same idea and
// the same options always give the same prompt, so the result is explainable.
//
// A model can be plugged in later (js/engines/ai-engine.js): when a key exists the
// panel offers "enhance with the model"; until then the rules are the whole feature.

const SUBJECTS = [
  [['قهوة', 'كوب قهوة', 'اسبريسو', 'لاتيه'], 'a cup of coffee with rising steam', 'drink'],
  [['شاي', 'كوب شاي'], 'a glass of hot tea', 'drink'],
  [['بحر', 'شاطئ', 'موج'], 'the sea with rolling waves', 'nature'],
  [['صحراء', 'رمل'], 'a desert dune landscape', 'nature'],
  [['جبل', 'جبال'], 'a mountain range', 'nature'],
  [['غابة', 'شجر', 'أشجار'], 'a forest of tall trees', 'nature'],
  [['سماء', 'سحاب', 'غيوم'], 'a dramatic cloudy sky', 'nature'],
  [['مدينة', 'شارع', 'عمارة', 'مباني'], 'a city street with tall buildings', 'city'],
  [['سيارة', 'عربية'], 'a car on the road', 'object'],
  [['موبايل', 'هاتف', 'تليفون'], 'a smartphone floating on a plain surface', 'product'],
  [['لابتوب', 'كمبيوتر'], 'a laptop on a clean desk', 'product'],
  [['ساعة'], 'a wristwatch in close-up', 'product'],
  [['عطر', 'برفان'], 'a perfume bottle on a stone pedestal', 'product'],
  [['كتاب', 'كتب'], 'an open book with soft pages', 'object'],
  [['فاكهة', 'برتقال', 'تفاح', 'ليمون'], 'fresh fruit with water droplets', 'food'],
  [['طعام', 'أكل', 'طبق'], 'a plated dish shot from above', 'food'],
  [['قطة', 'قط'], 'a cat looking at the camera', 'animal'],
  [['كلب'], 'a dog in motion', 'animal'],
  [['طير', 'عصفور'], 'a bird in flight', 'animal'],
  [['ورد', 'زهور', 'زهرة'], 'a bouquet of flowers', 'nature'],
  [['شعار', 'لوجو'], 'a clean logo mark on a plain background', 'logo'],
  [['بوستر', 'إعلان'], 'a poster layout with a strong focal point', 'poster'],
  [['غرفة', 'أوضة'], 'an interior room with furniture', 'interior'],
  [['مطبخ'], 'a modern kitchen interior', 'interior'],
  [['رجل', 'ولد', 'شخص', 'بنت', 'امرأة', 'طفل'], 'a person as the main subject', 'person'],
  [['نادي', 'كرة'], 'a football on a stadium pitch', 'sport'],
  [['مدرسة', 'تعليم'], 'a study desk with books and a notebook', 'object'],
  [['سفر', 'حقيبة'], 'a travel bag packed for a trip', 'object']
];

const MOODS = [
  [['هادي', 'هادئ', 'ساكن', 'مريح'], 'calm and quiet', 'soft'],
  [['قوي', 'جريء', 'صادم'], 'bold and high contrast', 'dramatic'],
  [['حزين', 'كئيب'], 'melancholic and muted', 'dim'],
  [['مرح', 'مبهج', 'سعيد'], 'bright and cheerful', 'bright'],
  [['فخم', 'راقي', 'لكشري'], 'luxurious and refined', 'soft'],
  [['غامض', 'سري'], 'mysterious and shadowy', 'dim'],
  [['دافئ'], 'warm and inviting', 'warm'],
  [['بارد'], 'cool and crisp', 'cold']
];

const COLORS = [
  [['أحمر'], 'red'], [['أزرق'], 'deep blue'], [['أخضر'], 'green'], [['أصفر'], 'yellow'],
  [['برتقالي'], 'orange'], [['بنفسجي'], 'violet'], [['وردي'], 'pink'], [['أسود'], 'black'],
  [['أبيض'], 'white'], [['ذهبي'], 'gold'], [['فضي'], 'silver'], [['بني'], 'brown'],
  [['تركواز', 'فيروزي'], 'turquoise'], [['بيج'], 'beige']
];

const TIMES = [
  [['صباح', 'فجر', 'شروق'], 'early morning light', 'golden hour'],
  [['ظهر', 'نهار'], 'midday light', 'hard noon'],
  [['غروب', 'مغرب'], 'sunset light', 'golden hour'],
  [['ليل', 'مساء', 'ليلي'], 'night scene with practical lights', 'night']
];

export const STYLES = [
  { id: 'photo', ar: 'فوتوغرافي', en: 'Photographic', tags: '50mm lens, shallow depth of field, fine detail' },
  { id: '3d', ar: '3D', en: '3D render', tags: '3D render, soft global illumination, octane render, clean surfaces' },
  { id: 'flat', ar: 'مسطح', en: 'Flat vector', tags: 'flat vector illustration, solid shapes, minimal shading, crisp edges' },
  { id: 'cine', ar: 'سينمائي', en: 'Cinematic', tags: 'cinematic still, anamorphic flare, film grain, teal and orange grade' },
  { id: 'retro', ar: 'ريترو', en: 'Retro print', tags: 'retro print poster, halftone texture, limited palette, 1970s feel' },
  { id: 'water', ar: 'ألوان مائية', en: 'Watercolour', tags: 'watercolour painting, soft bleeding edges, paper texture' }
];

export const RATIOS = [
  { id: '1:1', ar: 'مربع ١:١', en: 'Square 1:1', note: 'منشور إنستجرام' },
  { id: '4:5', ar: 'طولي ٤:٥', en: 'Portrait 4:5', note: 'بوست فيد' },
  { id: '9:16', ar: 'ستوري ٩:١٦', en: 'Story 9:16', note: 'ستوري/ريلز' },
  { id: '16:9', ar: 'عريض ١٦:٩', en: 'Wide 16:9', note: 'غلاف/يوتيوب' },
  { id: '3:2', ar: 'كاميرا ٣:٢', en: 'Camera 3:2', note: 'تصوير' }
];

export const SHOTS = [
  { id: 'close', ar: 'قريبة', en: 'Close-up', tags: 'close-up shot, subject fills the frame' },
  { id: 'wide', ar: 'واسعة', en: 'Wide', tags: 'wide establishing shot, subject in context' },
  { id: 'macro', ar: 'ماكرو', en: 'Macro', tags: 'macro shot, extreme detail on texture' },
  { id: 'top', ar: 'من فوق', en: 'Top-down', tags: 'top-down flat lay, straight above' },
  { id: 'low', ar: 'من تحت', en: 'Low angle', tags: 'low angle shot, subject looks powerful' }
];

const COMPOSITIONS = [
  'rule of thirds, strong focal point, negative space on one side',
  'centred symmetrical composition, balanced weight',
  'diagonal composition, leading lines into the subject',
  'layered depth, foreground bokeh behind the subject',
  'minimal composition, subject small in a large frame',
  'tight framing, subject bleeding off the edges'
];

// Design-type templates. Each one is the recipe a working designer would give: where the
// subject sits, where the text goes, how it is lit, and the ratio the platform wants. The
// realism clause is not decoration — the point is a photograph, not an "AI image".
export const DESIGN_TYPES = [
  {
    id: 'post',
    ar: 'بوست فيد',
    en: 'Feed post',
    ratio: '4:5',
    framing: 'single clear subject, generous negative space in the upper third for a headline',
    extra: ''
  },
  {
    id: 'story',
    ar: 'ستوري / ريلز',
    en: 'Story / Reels',
    ratio: '9:16',
    framing: 'vertical frame, subject in the middle third, clean space at the bottom for a button',
    extra: ''
  },
  {
    id: 'banner',
    ar: 'بانر / غلاف',
    en: 'Banner / cover',
    ratio: '16:9',
    framing: 'wide frame, subject on one side, the other side kept empty for text',
    extra: ''
  },
  {
    id: 'product',
    ar: 'صورة منتج',
    en: 'Product shot',
    ratio: '1:1',
    framing: 'the product alone and complete in frame, seamless plain background, no props competing with it',
    extra: 'commercial product photograph, true product colours'
  },
  {
    id: 'thumb',
    ar: 'صورة مصغّرة',
    en: 'Thumbnail',
    ratio: '16:9',
    framing: 'one bold subject filling most of the frame, readable at small size',
    extra: ''
  }
];

// Natural colour and real materials — the opposite of the plastic, cartoonish look.

// The realism layer: an optional extra sentence that turns a generic description into the language a
// photographer would use — a real lens and aperture, a named light with a direction, honest material
// texture, and the small imperfections a real lens leaves. It is scaled by what the design is: a sports
// poster gets sweat and fabric under floodlights, not the pore-level detail of a portrait.
export const REALISM_LAYERS = {
  portrait: {
    ar: 'بورتريه',
    full: 'shot on 85mm at f/1.8, window light from the left with a soft fill, visible skin pores and fine hair, real fabric weave, faint chromatic aberration at the edges, natural vignette',
    short: '85mm f/1.8, window light from the left, real skin texture, faint chromatic aberration, natural vignette'
  },
  sports: {
    ar: 'رياضي',
    full: 'shot on 200mm at f/2.8, stadium floodlights mixed with cool sky fill, sweat on skin, fabric grain on the kit, slight lens flare, natural vignette',
    short: '200mm f/2.8, mixed floodlights, sweat and fabric grain, slight flare, natural vignette'
  },
  product: {
    ar: 'منتج',
    full: 'shot on 100mm macro at f/8, large softbox above right with a white bounce fill, real surface texture and micro-scratches, honest reflections, natural vignette',
    short: '100mm macro f/8, softbox above right plus bounce, real surface texture, natural vignette'
  },
  food: {
    ar: 'أكل',
    full: 'shot on 50mm at f/2.8, side window light with a small reflector, visible crumb and steam, honest gloss, shallow depth of field, natural vignette',
    short: '50mm f/2.8, side window light, real crumb and steam, natural vignette'
  },
  place: {
    ar: 'مكان',
    full: 'shot on 24mm at f/5.6, available daylight with practical lamps mixed in, real wall texture and wear, correct perspective, natural vignette',
    short: '24mm f/5.6, available light with practicals, real wall texture, natural vignette'
  },
  generic: {
    ar: 'عام',
    full: 'shot on 50mm at f/2.8, one clear light source from the side, real material texture, faint chromatic aberration, natural vignette',
    short: '50mm f/2.8, one light from the side, real texture, natural vignette'
  }
};

// Which layer a design gets. A person in the frame is the one case where skin is the point.
export function realismLayerFor({ design = 'post', kind = '' } = {}) {
  // A person in the frame is the one case where skin detail is the point; everything else follows the
  // design type, so a thumbnail of a product does not get pore-level language.
  if (kind === 'person') return REALISM_LAYERS.portrait;
  if (design === 'product') return REALISM_LAYERS.product;
  if (design === 'story' || design === 'banner') return REALISM_LAYERS.place;
  if (design === 'thumb') return REALISM_LAYERS.sports;
  return REALISM_LAYERS.generic;
}

// The prompt has a length the providers still read properly. The layer goes in whole when there is room,
// and in its short form when there is not — never by dropping a section.
export const PROMPT_BUDGET = 620;

const REALISM = 'photorealistic, natural colour grading, real materials, no plastic look';

const NEGATIVE = 'text, watermark, logo watermark, extra limbs, deformed hands, blurry, low resolution, jpeg artifacts, oversaturated, cluttered background';
const NEGATIVE_REAL = 'cartoon, illustration, 3d render, cgi, plastic skin, over-smoothed, airbrushed, fake bokeh, ai artifacts, distorted proportions';

const normalize = (text) => String(text || '').toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '');

function find(list, text) {
  for (const [words, value] of list) {
    if (words.some((w) => text.includes(normalize(w)))) return value;
  }
  return null;
}

// Same match, but the whole entry comes back: [trigger words, english phrase, lighting key].
// The pair-only version above is fine for colours; moods and times of day need the third slot.
function findEntry(list, text) {
  for (const entry of list) {
    if (entry[0].some((w) => text.includes(normalize(w)))) return entry;
  }
  return null;
}

function detectSubject(text, raw) {
  for (const [words, subject, kind] of SUBJECTS) {
    if (words.some((w) => text.includes(normalize(w)))) return { subject, kind };
  }
  // No known noun: keep the user's own words as the subject instead of inventing one.
  return { subject: String(raw || '').trim() || 'the main idea', kind: 'idea' };
}

// A stable seed so "regenerate" gives a different but still reproducible variant.
function seedOf(text, salt) {
  let h = 2166136261;
  for (const ch of text + '|' + salt) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

export function buildPrompt(idea, opts = {}) {
  const raw = String(idea || '').trim();
  if (!raw) return { ok: false, reason: 'emptyIdea' };
  const text = normalize(raw);
  const design = DESIGN_TYPES.find((d) => d.id === opts.design) || DESIGN_TYPES[0];
  const style = STYLES.find((s) => s.id === opts.style) || STYLES[0];
  // A design type brings its own ratio; an explicit choice still wins.
  const ratio = RATIOS.find((r) => r.id === opts.ratio) || RATIOS.find((r) => r.id === design.ratio) || RATIOS[0];
  const shot = SHOTS.find((s) => s.id === opts.shot) || SHOTS[1];

  const subject = detectSubject(text, raw);
  const mood = findEntry(MOODS, text);
  const colors = COLORS.filter(([words]) => words.some((w) => text.includes(normalize(w)))).map(([, en]) => en);
  const time = findEntry(TIMES, text);
  const seed = seedOf(text, opts.variant || 0);

  const light = time ? time[2] : (mood ? mood[2] : 'soft');
  const lighting = {
    soft: 'soft diffused light, gentle shadows',
    dramatic: 'hard directional light, deep shadows, strong contrast',
    dim: 'low-key lighting, single light source',
    bright: 'bright even lighting, minimal shadows',
    warm: 'warm golden light, soft falloff',
    cold: 'cool blue light, crisp edges',
    night: 'night lighting, glowing highlights, deep blacks',
    'golden hour': 'golden hour light, long soft shadows',
    'hard noon': 'hard midday light, short sharp shadows'
  }[light] || 'soft diffused light';

  const palette = colors.length ? colors.slice(0, 3).join(' and ') : (mood ? `${mood[1]} tones` : 'balanced natural colours');

  const realistic = style.id === 'photo';
  const parts = [
    subject.subject,
    design.framing,
    `${shot.tags}`,
    `${style.tags}`,
    realistic ? REALISM : null,
    design.extra,
    lighting,
    `palette: ${palette}`,
    time ? `time of day: ${time[1]}` : null,
    mood ? `mood: ${mood[1]}` : null,
    design.id === 'product' ? null : (opts.background === 'plain' ? 'plain seamless background' : opts.background === 'scene' ? 'natural environment background' : 'clean uncluttered background'),
    COMPOSITIONS[seed % COMPOSITIONS.length],
    realistic ? null : 'high detail, sharp focus',
    `--ar ${ratio.id}`
  ].filter(Boolean);

  // The realism layer is extra, not a rule: off unless asked for, and it never replaces a section.
  let realismNote = null;
  if (opts.realism) {
    const layer = realismLayerFor({ design: design.id, kind: subject.kind });
    const base = parts.join(', ');
    const withFull = `${base}, ${layer.full}`;
    parts.push(withFull.length <= PROMPT_BUDGET ? layer.full : layer.short);
    realismNote = `طبقة الواقعية (زيادة، مش قاعدة): ${layer.ar} — ${withFull.length <= PROMPT_BUDGET ? 'الصيغة الكاملة' : 'الصيغة المختصرة'} (${parts.join(', ').length} حرف)`;
  }

  const negative = realistic ? `${NEGATIVE}, ${NEGATIVE_REAL}` : NEGATIVE;
  return {
    ok: true,
    prompt: parts.join(', '),
    negative,
    design: design.id,
    ratio: ratio.id,
    style: style.id,
    shot: shot.id,
    kind: subject.kind,
    seed,
    notes: [
      `النوع: ${design.ar} (${ratio.ar})`,
      `الموضوع: ${subject.subject}`,
      `الستايل: ${style.ar} · اللقطة: ${shot.ar} · النسبة: ${ratio.ar} (${ratio.note})`,
      `الإضاءة: ${lighting}`,
      `الألوان: ${palette}`,
      ...(realismNote ? [realismNote] : [])
    ]
  };
}

// Ready-to-paste block: the prompt, the negative prompt and the ratio on their own lines.
export function promptBlock(result) {
  if (!result || !result.ok) return '';
  return [
    result.prompt,
    '',
    `Negative prompt: ${result.negative}`,
    `Aspect ratio: ${result.ratio}`
  ].join('\n');
}
