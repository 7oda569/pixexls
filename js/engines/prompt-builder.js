// The prompt builder: an Arabic idea in, a provider-ready English prompt out, with the source of every
// section, the warnings that matter, and no network calls at all. The pack (docs/prompt-pack.json, also
// shipped as prompt-pack-data.js) holds the measured facts — providers, aspect table, presets,
// exclusions, lint rules — so nothing here is a guess about what a provider can do.
//
// Measured 1 Jan 2027 by the research pass that wrote the pack:
//   the Worker answers 1024×1024 only, flux-1-schnell, ~1387ms, no watermark;
//   Pollinations answers with the `sana` model at most 589,824 px, ~4090ms, watermark burned in even
//   with nologo=true; FLUX 2 on the Worker needs multipart and refuses JSON (502).
import { PACK } from './prompt-pack-data.js';
import { measuresFor, measureSentence, measureLabels, paletteHexes, PARAMETERS } from './precision-lexicon.js';

export { PACK };

const PROVIDERS = PACK.providers;
const ORDER = PACK.promptSkeleton.order;
const JOIN = PACK.promptSkeleton.join;
const SECTIONS = new Map(PACK.sections.map((s) => [s.id, s]));

// A small design lexicon. It is a translation table, not a model: anything it cannot translate stays
// out of the prompt and is reported, because half-Arabic prompts come back as noise.
export const LEXICON = [
  // style / medium
  ['بوستر', 'poster'], ['إعلان', 'advertisement'], ['غلاف', 'cover'], ['صورة', 'photograph'],
  ['فوتوغرافي', 'photographic'], ['واقعي', 'photorealistic'], ['فيكتور', 'vector'], ['رسم', 'illustration'],
  ['ثري دي', '3d render'], ['مينيمال', 'minimal'], ['بسيط', 'minimal'], ['فخم', 'luxurious'],
  ['نظيف', 'clean'], ['رياضي', 'sports'], ['سينمائي', 'cinematic'],
  // subject
  ['لاعب', 'footballer'], ['لاعبين', 'two footballers facing each other, silhouetted'], ['كورة', 'football'], ['مباراة', 'match'],
  ['قهوة', 'coffee cup'], ['فنجان', 'cup'], ['كاميرا', 'camera'], ['منتج', 'product'],
  ['شخص', 'person'], ['بورتريه', 'portrait'], ['سيارة', 'car'], ['زجاجة', 'bottle'],
  ['عطر', 'perfume bottle'], ['كتاب', 'book'], ['موبايل', 'phone'],
  ['رعب', 'horror scene'], ['فيلم', 'film still'], ['ألبوم', 'album cover artwork'], ['موسيقى', 'music artwork'],
  ['طعام', 'food plate'], ['حذاء', 'shoe'], ['ساعة', 'wristwatch'], ['مجوهرات', 'jewellery'],
  ['جبل', 'mountain range'], ['مدينة', 'city skyline'], ['قمر', 'moon'], ['ورد', 'flowers'],
  // setting
  ['استاد', 'floodlit stadium'], ['ملعب', 'pitch'], ['بالليل', 'at night'], ['شارع', 'street'],
  ['استوديو', 'studio'], ['مطبخ', 'kitchen'], ['مكتب', 'office'], ['صحراء', 'desert'],
  ['بحر', 'sea'], ['خشب', 'wooden surface'], ['ترابيزة', 'table'],
  // lighting
  ['إضاءة', 'dramatic lighting'], ['اضاءة', 'dramatic lighting'], ['ضوء', 'directional light'], ['شمس', 'sunlight'],
  ['دراماتيك', 'dramatic'], ['ناعم', 'soft'], ['قوي', 'hard'], ['ظل', 'shadow'],
  ['نيون', 'neon glow'], ['ذهبي', 'golden hour'], ['كشافات', 'hard stadium floodlights from behind, haze and rim light'],
  // camera
  ['قريب', 'close-up'], ['واسع', 'wide shot'], ['زوم', 'telephoto'], ['ماكرو', 'macro'],
  ['عمق', 'shallow depth of field'], ['عدسة', 'lens'], ['كاميرا ٣٥', '35mm lens'],
  // composition
  ['مساحة فاضية', 'generous negative space'], ['مساحة سلبية', 'negative space'],
  ['وسط', 'centred'], ['متماثل', 'symmetrical'], ['فوق', 'in the upper half'],
  ['تحت', 'in the lower half'], ['يمين', 'on the right'], ['شمال', 'on the left'],
  ['تكوين', 'composition'],
  // colours
  ['أزرق', 'deep blue'], ['احمر', 'red'], ['أحمر', 'red'], ['أسود', 'black'], ['ابيض', 'white'],
  ['أبيض', 'white'], ['رمادي', 'grey'], ['أخضر', 'green'], ['برتقالي', 'orange'],
  ['ترابي', 'earth tones'], ['داكن', 'dark'], ['فاتح', 'light'],
  // background
  ['خلفية', 'background'], ['فراغ', 'empty space'], ['سادة', 'plain background'],
  ['مزدحم', 'cluttered'], ['غرفة', 'room']
];

const NEGATIVE_PHRASE = /\b(no|without|don't|never)\b/i;

// Which provider id the pack knows, and what it can really do.
export function providerById(id) {
  return PROVIDERS[id] || null;
}

export function presetById(id) {
  return PACK.presets.find((p) => p.id === id) || null;
}

// The real size a provider will hand back for a ratio. Never a promise it cannot keep.
export function aspectFor(ratio, providerId = 'worker-flux') {
  const row = PACK.aspectTable.find((a) => a.ratio === ratio);
  if (!row) {
    return { ratio, width: 1024, height: 1024, exact: false, note: `النسبة ${ratio} مش في الجدول — هتتقص بعد التوليد.` };
  }
  if (providerId === 'worker-flux') {
    const size = (PROVIDERS['worker-flux'].constraints.sizes || [[1024, 1024]])[0];
    return {
      ratio, width: size[0], height: size[1], exact: ratio === '1:1',
      note: ratio === '1:1' ? '' : `السيرفر بيرجّع ${size[0]}×${size[1]} بس — النسبة ${ratio} هتتقص بعد التوليد.`
    };
  }
  const size = row.pollinations || [768, 768];
  const px = size[0] * size[1];
  const cap = PROVIDERS['pollinations-sana'] && PROVIDERS['pollinations-sana'].constraints
    ? PROVIDERS['pollinations-sana'].constraints.maxPixels || 589824 : 589824;
  return {
    ratio, width: size[0], height: size[1], exact: px <= cap,
    note: px > cap ? `المقاس ${size[0]}×${size[1]} فوق حد ${cap} بكسل — هيترفض.` : ''
  };
}

// Read the idea. Whatever it cannot translate is reported, never guessed.
export function parseIdea(idea, { presetId = null } = {}) {
  const text = String(idea || '').trim();
  const lang = /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en';
  const preset = presetId ? presetById(presetId) : null;
  const found = {};
  const lower = text.toLowerCase();
  for (const [ar, en] of LEXICON) {
    if (text.includes(ar)) {
      const bucket = bucketFor(ar);
      if (bucket && !found[bucket]) found[bucket] = en;
    }
  }
  // A purely stylistic idea ("a minimal vector poster in earth tones") names no subject. Rather than
  // returning nothing, the style decides the kind of subject — and the source still says it came from
  // the style, not from the person's words.
  const STYLE_SUBJECT = {
    'vector': 'abstract geometric composition',
    '3d render': 'abstract three-dimensional form',
    'photographic': 'still life subject',
    'photorealistic': 'still life subject',
    'illustration': 'illustrated scene',
    'minimal': 'one simple object in a large empty field',
    'cinematic': 'cinematic scene',
    'poster': 'single graphic subject'
  };
  const subject = found.subject || (found.style && STYLE_SUBJECT[found.style]) || (lang === 'en' ? text : '');
  return { text, lang, preset, found, subject, translated: !!subject };
}

function bucketFor(word) {
  const style = ['بوستر', 'إعلان', 'غلاف', 'صورة', 'فوتوغرافي', 'واقعي', 'فيكتور', 'رسم', 'ثري دي', 'مينيمال', 'بسيط', 'فخم', 'نظيف', 'رياضي', 'سينمائي'];
  const subject = ['لاعب', 'لاعبين', 'كورة', 'مباراة', 'قهوة', 'فنجان', 'كاميرا', 'منتج', 'شخص', 'بورتريه', 'سيارة', 'زجاجة', 'عطر', 'كتاب', 'موبايل',
    'رعب', 'فيلم', 'ألبوم', 'موسيقى', 'طعام', 'حذاء', 'ساعة', 'مجوهرات', 'جبل', 'مدينة', 'قمر', 'ورد'];
  const setting = ['استاد', 'ملعب', 'بالليل', 'شارع', 'استوديو', 'مطبخ', 'مكتب', 'صحراء', 'بحر', 'خشب', 'ترابيزة'];
  const lighting = ['إضاءة', 'اضاءة', 'ضوء', 'شمس', 'دراماتيك', 'ناعم', 'قوي', 'ظل', 'نيون', 'ذهبي', 'كشافات'];
  const camera = ['قريب', 'واسع', 'زوم', 'ماكرو', 'عمق', 'عدسة', 'كاميرا ٣٥'];
  const composition = ['مساحة فاضية', 'مساحة سلبية', 'وسط', 'متماثل', 'فوق', 'تحت', 'يمين', 'شمال', 'تكوين'];
  const colors = ['أزرق', 'احمر', 'أحمر', 'أسود', 'ابيض', 'أبيض', 'رمادي', 'أخضر', 'برتقالي', 'ترابي', 'داكن', 'فاتح'];
  const background = ['خلفية', 'فراغ', 'سادة', 'مزدحم', 'غرفة'];
  if (style.includes(word)) return 'style';
  if (subject.includes(word)) return 'subject';
  if (setting.includes(word)) return 'setting';
  if (lighting.includes(word)) return 'lighting';
  if (camera.includes(word)) return 'camera';
  if (composition.includes(word)) return 'composition';
  if (colors.includes(word)) return 'colors';
  if (background.includes(word)) return 'background';
  return null;
}

// Turn a negative into the positive request the provider can actually follow. Returns the text and
// whether anything was rewritten, so the interface can say so instead of changing it in silence.
export function toPositive(text) {
  let out = String(text || '');
  let changed = false;
  for (const row of PACK.exclusionsMap) {
    const re = new RegExp(row.avoid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (re.test(out)) { out = out.replace(re, row.write); changed = true; }
  }
  // The pack's own replacements can carry a negative clause ("no lettering on surfaces"). The providers
  // do not follow negatives at all, so any clause that still says no/without is dropped here.
  if (changed) {
    out = out.split(/,\s*/).filter((clause) => !/^(no|without|never)\b/i.test(clause.trim())).join(', ');
  }
  return { text: out, changed };
}

export function lintPrompt(prompt, providerId = 'worker-flux') {
  const text = String(prompt || '');
  const warnings = [];
  const budget = PACK.promptSkeleton.lengthBudget[providerId] || [300, 900];
  for (const check of PACK.lint.checks) {
    let hit = false;
    try { hit = new RegExp(check.test).test(text); } catch { hit = false; }
    if (!hit) continue;
    if (check.id === 'too-short' && text.length >= budget[0]) continue;
    if (check.id === 'too-long' && text.length <= budget[1]) continue;
    warnings.push({ id: check.id, ar: check.message_ar });
  }
  return warnings;
}

export function explain(result) {
  if (!result || !result.ok) return result && result.message_ar ? result.message_ar : '';
  const size = `${result.aspect.width}×${result.aspect.height}`;
  return `برومبت ${result.chars} حرف · ${size} · نيجاتيف مش مدعوم`;
}

const isArabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));

export function buildImagePrompt(input = {}) {
  const idea = String(input.idea || '').trim();
  const providerId = input.provider || 'worker-flux';
  const provider = providerById(providerId);
  if (!provider) return { ok: false, reason: 'noProvider', message_ar: 'المزوّد ده مش موجود في الكتالوج — اختار من القائمة.' };
  if (!idea) return { ok: false, reason: 'emptyIdea', message_ar: 'اكتب فكرة الأول — كلمة واحدة مش كفاية.' };
  const parsed = parseIdea(idea, { presetId: input.presetId });
  const preset = parsed.preset;
  if (!preset && idea.split(/\s+/).filter(Boolean).length < 3) {
    return { ok: false, reason: 'tooShort', message_ar: 'الفكرة قصيرة — ضيف إضاءة أو تكوين، أو اختار بريف جاهز.' };
  }
  if (parsed.lang === 'ar' && !parsed.translated) {
    return { ok: false, reason: 'untranslatable', message_ar: 'مش قادر أحوّل الفكرة لإنجليزي من غير ما أخترع. اكتبها إنجليزي أو استخدم بريف جاهز.' };
  }

  const warnings = [];
  const sections = [];
  const why = [];
  const defaults = (preset && preset.defaults) || {};
  const override = input.sections || {};

  for (const id of ORDER) {
    let text = override[id] || parsed.found[id] || defaults[id] || '';
    // A preset default is still a request to the model: it may not ask for anything the pack forbids
    // (team names, scoreboards, burned-in text).
    if (text && /scoreboard|team name|club name|text on|lettering/i.test(text)) text = '';
    let source = override[id] ? 'you' : parsed.found[id] ? 'idea' : defaults[id] ? 'preset' : 'default';
    if (!text) { text = ''; source = 'default'; }
    if (isArabic(text)) { warnings.push({ id: 'arabic-section', ar: `قسم «${SECTIONS.get(id) ? SECTIONS.get(id).en : id}» فيه عربي — اتشال.` }); text = ''; }
    if (text) sections.push({ id, en: text, source });
  }

  // The empty-space request is a composition instruction, and it is the one the person asks for most.
  if (input.emptySpace && input.emptySpace !== 'none') {
    const map = { top: 'generous empty space in the upper third for a headline', bottom: 'generous empty space in the lower third', left: 'subject on the right, empty space on the left', right: 'subject on the left, empty space on the right' };
    const existing = sections.find((s) => s.id === 'composition');
    if (existing) existing.en = `${existing.en}, ${map[input.emptySpace]}`;
    else sections.push({ id: 'composition', en: map[input.emptySpace], source: 'you' });
  }

  const ratio = input.aspect || (preset && preset.aspect) || '1:1';
  const aspect = aspectFor(ratio, providerId);
  if (!aspect.exact) warnings.push({ id: 'aspect-not-supported', ar: aspect.note });

  // Precision mode: every section that has a measurable parameter gets its number, with its unit, inside
  // the sentence the provider reads. The numbers come from the lexicon's written rules, never invented here.
  const precision = input.precision !== false;
  const measures = precision
    ? measuresFor({
      idea,
      presetId: input.presetId || null,
      emptySpace: input.emptySpace || 'none',
      aspect: ratio,
      presetText: preset && preset.defaults ? Object.values(preset.defaults).join(' ') : ''
    })
    : null;
  if (precision && measures) {
    // A value measured off a reference picture wins over the rule, and says so.
    for (const [k, v] of Object.entries(input.measured || {})) {
      if (measures[k]) measures[k] = { ...measures[k], ...v, from: 'measured' };
    }
    const paletteName = (preset && preset.defaults && preset.defaults.colors) || (parsed.found && parsed.found.colors) || '';
    if (measures['colors.hex'] && measures['colors.hex'].from !== 'measured') {
      const hexes = paletteHexes(paletteName);
      measures['colors.hex'].value = hexes ? hexes.join(' ') : null;
      measures['colors.hex'].why = hexes ? 'ألوان البريف بالهيكس' : 'البريف مسمّاش بالِت معروف — مفيش هيكس مخترع';
    }
    // A clause whose number the section already carries is not repeated: the budget is small and a
    // duplicate «200mm … 200mm» teaches the model nothing.
    const dedupe = (section, sentence) => sentence.split(' · ').map((clause) => {
      const nums = clause.match(/\d+(?:\.\d+)?(?:mm|K|°|px|%|s)?/g) || [];
      const already = nums.length && nums.every((n) => section.includes(n));
      return already ? '' : clause;
    }).filter(Boolean).join(' · ');
    for (const s of sections) {
      const sentence = dedupe(s.en || '', measureSentence(s.id, measures, paletteName));
      if (!sentence) continue;
      s.en = `${s.en} · ${sentence}`;
      s.measures = measureLabels(s.id, measures, paletteName);
    }
    // The subject's scale lives in the composition sentence, so a section that had no text still gets one.
    if (!sections.some((s) => s.id === 'composition')) {
      const sentence = measureSentence('composition', measures, paletteName);
      if (sentence) sections.push({ id: 'composition', en: sentence, source: 'default', measures: measureLabels('composition', measures, paletteName) });
    }
  }

  let prompt = sections.map((s) => s.en).filter(Boolean).join(JOIN);
  const positive = toPositive(prompt);
  if (positive.changed) {
    prompt = positive.text;
    warnings.push({ id: 'exclusions-rewritten', ar: 'الاستبعاد اتحوّل لطلب إيجابي — المزوّدين مش بينفّذوا النيجاتيف.' });
  }
  if (isArabic(prompt)) {
    prompt = prompt.replace(/[\u0600-\u06FF]+/g, ' ').replace(/\s+/g, ' ').trim();
    warnings.push({ id: 'arabic-stripped', ar: 'حروف عربية اتشالت من البرومبت.' });
  }

  const budget = PACK.promptSkeleton.lengthBudget[providerId] || [300, 900];
  // The number the panel shows must be the number the trim below enforces, not the provider's ceiling:
  // a prompt that says 2048 and is cut at 900 is a lying counter.
  const maxChars = Math.min((provider.constraints && provider.constraints.maxChars) || budget[1], budget[1]);
  // Trim from the least important end (background, then colours), so the first sections survive.
  const droppable = ['background', 'colors'];
  while (prompt.length > maxChars && sections.length > 3) {
    const victim = [...sections].reverse().find((s) => droppable.includes(s.id)) || sections[sections.length - 1];
    sections.splice(sections.indexOf(victim), 1);
    prompt = sections.map((s) => s.en).filter(Boolean).join(JOIN);
    warnings.push({ id: 'trimmed', ar: `اتقصّر البرومبت لميزانية المزوّد — قسم «${victim.id}» اتشال.` });
  }

  for (const s of sections) why.push({ part: s.id, reason_ar: s.source === 'idea' ? 'من فكرتك' : s.source === 'preset' ? 'من البريف' : s.source === 'you' ? 'كتبته إنت' : 'افتراضي' });

  warnings.push(...lintPrompt(prompt, providerId));

  const fallbackProvider = providerId === 'worker-flux' ? 'pollinations-sana' : 'worker-flux';
  const fbAspect = aspectFor(ratio, fallbackProvider);

  return {
    ok: true,
    prompt,
    measures: measures || null,
    parameterCount: measures ? PARAMETERS.length : 0,
    provider: providerId,
    chars: prompt.length,
    maxChars,
    negative: '',
    negativeEnforced: false,
    aspect,
    sections,
    warnings,
    why,
    fallback: {
      provider: fallbackProvider,
      note: fallbackProvider === 'pollinations-sana'
        ? `لو السيرفر خلص، Pollinations بيدي ${fbAspect.width}×${fbAspect.height} بشعار محروق في الركن.`
        : 'لو Pollinations وقع، السيرفر بيدي 1024×1024.'
    }
  };
}

export function toProviderParams(prompt, providerId = 'worker-flux', aspect = { width: 1024, height: 1024 }) {
  if (providerId === 'pollinations-sana') {
    return {
      url: `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`,
      query: { width: aspect.width, height: aspect.height, nologo: true },
      negative: '', negativeEnforced: false
    };
  }
  return { body: { prompt }, size: { width: aspect.width, height: aspect.height }, negative: '', negativeEnforced: false };
}
