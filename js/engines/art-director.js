// The art director (req. 5 of Mahmoud's generation recipe, in the editor): an idea goes in, and what
// comes out is the full brief — frame, lens, distance, lighting with its key/rim/fill ratios, the angle,
// the palette and the backdrop — every clause written out, then handed to the prompt builder that
// already knows the provider's limits. No network, no key, no account: it is a written table, not a model.

export const FRAMES = [
  { id: 'close', ar: 'فريم قريب', en: 'tight close-up, the face fills two thirds of the frame, 85mm lens at f/1.8, shot from 1.2 metres' },
  { id: 'medium', ar: 'نص الجسم', en: 'medium shot from the waist up, 50mm lens at f/2.8, shot from 2.5 metres' },
  { id: 'full', ar: 'جسم كامل', en: 'full-body shot, 35mm lens at f/4, feet to head with air above the head, shot from 4 metres' },
  { id: 'wide', ar: 'واسع', en: 'wide establishing shot, the subject takes one third of the frame, 24mm lens at f/5.6, shot from 6 metres' },
  { id: 'macro', ar: 'ماكرو', en: 'macro detail shot, 100mm macro lens at f/4, texture fills the frame' }
];

export const LIGHTS = [
  { id: 'rimfill', ar: 'ريم + فيل', en: 'key light at 45 degrees camera-left, 1.5 metres away, 90cm softbox · rim light behind the subject 2 stops brighter than the key, drawing a thin edge along the shoulder and hair · fill light from camera-right 2 stops under the key · background one stop darker than the fill' },
  { id: 'soft', ar: 'ناعم', en: 'one large soft source at 45 degrees · soft shadow edge · white bounce fill 1.5 stops under the key · no hard specular highlights' },
  { id: 'hard', ar: 'قاسي', en: 'one hard source at 60 degrees · crisp shadow edge with a clean falloff · no fill · deep contrast · background 2 stops darker than the subject' },
  { id: 'neon', ar: 'نيون', en: 'two neon sources, cyan from camera-left and magenta from camera-right · rim light along the shoulders · ambient 1 stop under the key' },
  { id: 'golden', ar: 'ساعة ذهبية', en: 'low golden-hour sun behind the subject 15 degrees above the horizon · warm rim light on the edge · soft sky fill 2 stops under the key · long shadows' },
  { id: 'studio', ar: 'استوديو', en: 'three-point studio lighting · key at 45 degrees through a 90cm softbox · fill 2 stops under the key · hair light from above and behind, 1 stop over the key' }
];

export const ANGLES = [
  { id: 'eye', ar: 'مستوى العين', en: 'camera at eye level, horizon level' },
  { id: 'low', ar: 'من تحت', en: 'camera 30cm below eye level looking up, the subject looms, verticals converge slightly' },
  { id: 'high', ar: 'من فوق', en: 'camera 60cm above eye level looking down, the subject sits smaller in the frame' },
  { id: 'threequarter', ar: 'تلاتة أرباع', en: 'three-quarter turn to the camera, shoulders at 45 degrees, the far eye slightly behind the near one' },
  { id: 'profile', ar: 'بروفايل', en: 'full profile, the nose on the edge line of the frame' },
  { id: 'dutch', ar: 'مايل', en: 'dutch tilt of 8 degrees, the horizon off level' }
];

export const MOODS = [
  { id: 'lux', ar: 'فخم', style: 'editorial luxury advertisement, photorealistic, fine grain, high clarity', colors: 'deep charcoal, warm gold accents, natural muted skin tones', hexes: ['#1F1F22', '#C9A227', '#C08A63'], background: 'seamless dark backdrop with a soft gradient behind the subject' },
  { id: 'sports', ar: 'رياضي', style: 'sports campaign poster, photorealistic, high clarity, crisp detail', colors: 'team red and black, cold white highlights', hexes: ['#C81D25', '#111111', '#F2F2F2'], background: 'floodlit stadium at night, haze in the air, crowd blurred far behind' },
  { id: 'cinematic', ar: 'سينمائي', style: 'cinematic film still, anamorphic look, subtle grain, shallow depth of field', colors: 'teal shadows, warm skin highlights', hexes: ['#0E3A45', '#E0B08A'], background: 'dressed location set, background falling out of focus' },
  { id: 'minimal', ar: 'مينيمال', style: 'minimal product photography, clean, high key, sharp edges', colors: 'off-white with one accent colour', hexes: ['#F5F3EF', '#C81D25'], background: 'plain seamless background, no props' },
  { id: 'street', ar: 'شارع', style: 'documentary street photography, available light, honest texture', colors: 'muted earth tones', hexes: ['#8A7A63', '#3A3630'], background: 'real street, background thrown out of focus' },
  { id: 'studio-portrait', ar: 'بورتريه استوديو', style: 'studio portrait, photorealistic, skin texture kept, no beauty smoothing', colors: 'neutral greys, true skin tone', hexes: ['#8C8C8C', '#C08A63'], background: 'seamless mid-grey backdrop, subject one metre from it' }
];

const byId = (list, id) => list.find((x) => x.id === id) || null;

// The brief, as the builder's own sections. Every field is written out here, so nothing downstream has to
// invent a lighting ratio or a lens: the builder only adds its measured numbers and trims to the provider.
export function direct(input = {}) {
  const idea = String(input.idea || '').trim();
  const subject = String(input.subject || '').trim();
  const frame = byId(FRAMES, input.frame || 'close');
  const light = byId(LIGHTS, input.light || 'rimfill');
  const angle = byId(ANGLES, input.angle || 'eye');
  const mood = byId(MOODS, input.mood || 'lux');
  if (!idea && !subject) {
    return { ok: false, reason: 'empty', message_ar: 'اكتب الفكرة أو الموضوع الأول — المخرج مش بيخترع الفكرة، بيكمّلها.' };
  }
  const notes = [];
  const sections = {
    style: mood.style,
    subject: [idea, subject].filter(Boolean).join(', '),
    setting: mood.background,
    lighting: light.en,
    camera: `${frame.en} · ${angle.en}`,
    composition: input.space && input.space !== 'none'
      ? `rule of thirds, the subject placed off centre, ${input.space} third left empty for the headline`
      : 'rule of thirds, the subject placed off centre, the eye on the upper third line',
    colors: mood.colors,
    background: mood.background
  };
  // The frame and the angle both talk about the camera; a duplicate clause teaches the model nothing and
  // eats the provider's character budget.
  const cameraNums = (frame.en.match(/\d+mm/g) || []).concat(angle.en.match(/\d+mm/g) || []);
  if (new Set(cameraNums).size < cameraNums.length) notes.push({ ar: 'العدسة اتكررت في الفريم والزاوية — سيبتها مرة واحدة.' });

  const fields = [
    { id: 'frame', ar: 'الفريم والعدسة', en: frame.en, picked: frame.ar },
    { id: 'light', ar: 'الإضاءة (مفتاح · ريم · فيل)', en: light.en, picked: light.ar },
    { id: 'angle', ar: 'الزاوية', en: angle.en, picked: angle.ar },
    { id: 'style', ar: 'المزاج والستايل', en: mood.style, picked: mood.ar },
    { id: 'colors', ar: 'البالِت', en: mood.colors, picked: mood.ar },
    { id: 'background', ar: 'الخلفية', en: mood.background, picked: mood.ar },
    { id: 'composition', ar: 'التكوين', en: sections.composition, picked: 'تلقائي' }
  ];
  const words = Object.values(sections).join(' ').split(/\s+/).filter(Boolean).length;
  return { ok: true, sections, fields, notes, words, chars: Object.values(sections).join(' ').length };
}

// What the panel says about itself: the choices it made, in Arabic, so the person can see the brief
// before it becomes a prompt.
export function explainBrief(result) {
  if (!result || !result.ok) return [];
  return result.fields.map((f) => `${f.ar}: ${f.en}`);
}
