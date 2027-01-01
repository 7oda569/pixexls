// Precision mode: every section of the prompt answers with a number and a unit, not an adjective.
//
// The rule this file follows: no value is invented at run time. Each one is either
//   (a) read off the idea by a written rule (`rules`, with the trigger and the reason), or
//   (b) the brief's own default (`presets`), or
//   (c) measured from a reference picture (`measured`, filled by the caller).
// A parameter that has not been proven to change what the provider returns carries `proven: false`
// and the panel says so — precision mode may not show a number as if it were doing work.
//
// Units are the photographer's and the print shop's own: mm, f-stops, degrees, Kelvin, hex, percent,
// stops of contrast, lines per inch.

export const PRECISION = {
  version: 1,
  // Every parameter starts unproven. A proof is two generations that differ in this one parameter and
  // nothing else, compared on pixels — done by scripts/prove-precision.mjs and recorded in
  // docs/precision-proofs.json. Nothing is marked proven by hand.
  proof: 'docs/precision-proofs.json',

  lighting: {
    // Colour temperature in Kelvin. The number is the light source, and the reason is what that source is.
    kelvin: [
      { k: 1900, when: /candle|candlelight|شمع/i, why: 'شمعة — ١٩٠٠ كلفن' },
      { k: 2700, when: /warm lamp|tungsten|home light|لمبة صفرا|بيت/i, why: 'لمبة تنجستن — ٢٧٠٠ كلفن' },
      { k: 3200, when: /studio tungsten|softbox tungsten/i, why: 'تنجستن استوديو — ٣٢٠٠ كلفن' },
      { k: 4000, when: /led|office light|مكتب/i, why: 'ليد أبيض محايد — ٤٠٠٠ كلفن' },
      { k: 5600, when: /stadium|floodlight|daylight|sun|استاد|شمس|نهار/i, why: 'كشافات ونهار — ٥٦٠٠ كلفن' },
      { k: 6500, when: /overcast|cloudy|غيم/i, why: 'نهار غايم — ٦٥٠٠ كلفن' },
      { k: 8000, when: /shade|blue hour|ظل|غروب/i, why: 'ظل/ساعة زرقا — ٨٠٠٠ كلفن' }
    ],
    defaultKelvin: 5600,
    // Direction of the key light in degrees, measured from the camera axis (0 = behind the camera,
    // 90 = side, 180 = straight behind the subject).
    angle: [
      { deg: 135, when: /rim light|backlight|behind|خلفي|كونترا/i, why: 'ضوء خلفي ١٣٥° — يفصل الموضوع عن الخلفية' },
      { deg: 45, when: /three.?quarter|key light|رئيسي/i, why: 'ضوء رئيسي ٤٥° — الشكل المعتاد للبورتريه' },
      { deg: 90, when: /side light|side lighting|جانبي/i, why: 'ضوء جانبي ٩٠° — يبرز الملمس' },
      { deg: 90, when: /top light|overhead|من فوق/i, why: 'ضوء من فوق ٩٠° ارتفاعًا' }
    ],
    defaultAngle: 45,
    // Soft or hard is a measured thing: the size of the source relative to the subject, in degrees.
    quality: [
      { id: 'soft', deg: 60, when: /soft|diffus|ناعم|منتشر/i, why: 'مصدر كبير ٦٠° — حرف الظل بيتدرّج' },
      { id: 'hard', deg: 8, when: /hard|harsh|حاد|قوي/i, why: 'مصدر صغير ٨° — حرف الظل حاد' }
    ],
    defaultQuality: 'soft',
    // Key-to-fill ratio in stops: how much darker the shadow side is.
    contrastStops: { editorial: 2, 'flat-swiss': 0.5, 'vector-poster': 0, '3d-studio': 1.5, 'sports-matchday': 3, 'negative-space': 1, 'product-shot': 1.5, portrait: 2.5 }
  },

  camera: {
    lens: [
      { mm: 200, when: /sport|match|action|رياض|مباراة|ماتش/i, why: '٢٠٠mm — يقرّب الموضوع ويضغط الخلفية' },
      { mm: 135, when: /portrait|face|بورتريه|وش/i, why: '١٣٥mm — يقلّل تشويه الملامح' },
      { mm: 100, when: /product|macro|منتج/i, why: '١٠٠mm ماكرو — تفاصيل المنتج بلا تشويه' },
      { mm: 85, when: /editorial|fashion|إعلان|موضة/i, why: '٨٥mm — بورتريه تحريري' },
      { mm: 50, when: /street|candid|documentary|شارع/i, why: '٥٠mm — زاوية العين' },
      { mm: 24, when: /landscape|interior|wide|منظر|واسع/i, why: '٢٤mm — واسع' }
    ],
    defaultLens: 50,
    aperture: { 'editorial': 2.8, 'flat-swiss': 8, 'vector-poster': 8, '3d-studio': 5.6, 'sports-matchday': 2.8, 'negative-space': 4, 'product-shot': 11, 'portrait': 1.8 },
    defaultAperture: 5.6,
    shutter: [
      { s: '1/2000', when: /sport|action|رياض|مباراة/i, why: '١/٢٠٠٠ — يجمّد الحركة' },
      { s: '1/250', when: /portrait|product|بورتريه|منتج/i, why: '١/٢٥٠ — حاد من الإيد' },
      { s: '1/60', when: /motion blur|حركة/i, why: '١/٦٠ — حركة مقصودة' }
    ],
    defaultShutter: '1/125',
    iso: 100
  },

  composition: {
    // The headline band and the margins are the two numbers a poster lives or dies by.
    headlineBandPct: { top: 33, bottom: 33, left: 0, right: 0, none: 0 },
    marginPct: 8,          // of the short side — the print convention this app already uses elsewhere
    negativeSpacePct: { 'negative-space': 60, editorial: 35, 'product-shot': 25, 'sports-matchday': 20, portrait: 25, 'flat-swiss': 40, 'vector-poster': 35, '3d-studio': 30 },
    defaultNegativeSpace: 30
  },

  colors: {
    // Palettes are written as hex with a coverage share, so the prompt can carry the exact value.
    palettes: {
      'deep navy and stadium white': ['#0B1B33', '#F4F6FA'],
      'warm editorial neutrals': ['#EFE7DA', '#2B2622'],
      'swiss red and black': ['#E4002B', '#111111', '#F5F5F0'],
      'matte studio grey': ['#D9D9D9', '#8C8C8C', '#3A3A3A'],
      'restrained film palette': ['#C9B8A0', '#4A4238', '#8FA6A0']
    },
    fallbackHex: ['#111111', '#F5F5F5'],
    coveragePct: { dominant: 60, secondary: 30, accent: 10 }
  },

  background: {
    // Blur in pixels at the output size, and the luminance band the background must stay inside so the
    // headline keeps its contrast.
    blurPx: { portrait: 12, editorial: 6, 'product-shot': 0, 'sports-matchday': 8, 'flat-swiss': 0, 'vector-poster': 0, '3d-studio': 0, 'negative-space': 4 },
    defaultBlurPx: 4,
    luminancePct: { light: 85, mid: 50, dark: 18 },
    defaultLuminance: 50
  },

  style: {
    // The output's own numbers: what medium it is, and how it is reproduced.
    medium: [
      { id: 'photograph', when: /photo|photograph|صورة|فوتو/i, print: '4-colour offset, 175 lpi', screen: 'sRGB, 8-bit' },
      { id: 'print', when: /poster|print|بوستر|مطبوع/i, print: '4-colour offset, 175 lpi', screen: 'sRGB, 8-bit' },
      { id: 'render', when: /3d|render|رندر/i, print: '4-colour offset, 175 lpi', screen: 'sRGB, 8-bit' }
    ],
    defaultMedium: 'photograph'
  },

  subject: {
    // How much of the frame the subject takes, as a percentage of its height.
    scalePct: { 'sports-matchday': 65, portrait: 70, 'product-shot': 55, editorial: 50, 'flat-swiss': 45, 'vector-poster': 60, '3d-studio': 50, 'negative-space': 35 },
    defaultScalePct: 50
  }
};

// The units, named once, so the panel and the tests cannot disagree about what a number means.
export const UNITS = {
  lens: 'mm', aperture: 'f/', angle: '°', kelvin: 'K', blur: 'px', pct: '%', stops: 'stops',
  shutter: 's', iso: 'ISO', lpi: 'lpi', hex: 'hex', deg: '°'
};

// What a real generation actually moved, measured 2 Jan 2027 with 15 images: one baseline, one repeat
// of the same prompt (that repeat is the noise: how far a parameter drifts on its own), then one image
// per parameter. A parameter counts as proven only when its attribute moved further than the noise.
// The five below did; the next five did not; the last four have no working measurement at all yet.
// 2 Jan 2027, later that night: quality, headline, margin and negative got a working measurement
// (frame-measure.js + the class comparison), so they left the "no measurement" list. They are measured
// now, but no generation has shown the provider obeys them yet — that is «مش مثبت», not «مش متقاس».
export const PROOF = {
  proven: ['lighting.angle', 'lighting.contrast', 'camera.lens', 'colors.hex', 'background.blur'],
  unproven: ['lighting.kelvin', 'camera.aperture', 'camera.shutter', 'background.luminance', 'subject.scale',
    'lighting.quality', 'composition.headline', 'composition.margin', 'composition.negative'],
  unmeasured: []
};

// 'proven' | 'unproven' | 'unmeasured' | null (a value that came off a reference picture, not a rule).
export function proofFor(id) {
  if (!id) return null;
  if (PROOF.proven.includes(id)) return 'proven';
  if (PROOF.unproven.includes(id)) return 'unproven';
  if (PROOF.unmeasured.includes(id)) return 'unmeasured';
  return null;
}

export const PARAMETERS = [
  { id: 'lighting.kelvin', section: 'lighting', ar: 'حرارة اللون', unit: UNITS.kelvin },
  { id: 'lighting.angle', section: 'lighting', ar: 'اتجاه الضوء', unit: UNITS.angle },
  { id: 'lighting.quality', section: 'lighting', ar: 'نعومة الضوء', unit: UNITS.deg },
  { id: 'lighting.contrast', section: 'lighting', ar: 'نسبة التباين', unit: UNITS.stops },
  { id: 'camera.lens', section: 'camera', ar: 'العدسة', unit: UNITS.lens },
  { id: 'camera.aperture', section: 'camera', ar: 'الفتحة', unit: UNITS.aperture },
  { id: 'camera.shutter', section: 'camera', ar: 'سرعة الغالق', unit: UNITS.shutter },
  { id: 'composition.headline', section: 'composition', ar: 'شريط العنوان', unit: UNITS.pct },
  { id: 'composition.margin', section: 'composition', ar: 'الهامش', unit: UNITS.pct },
  { id: 'composition.negative', section: 'composition', ar: 'المساحة السلبية', unit: UNITS.pct },
  { id: 'colors.hex', section: 'colors', ar: 'ألوان بالهيكس', unit: UNITS.hex },
  { id: 'background.blur', section: 'background', ar: 'بلور الخلفية', unit: UNITS.blur },
  { id: 'background.luminance', section: 'background', ar: 'سطوع الخلفية', unit: UNITS.pct },
  { id: 'subject.scale', section: 'subject', ar: 'حجم الموضوع', unit: UNITS.pct }
];

// The brief names its palette in its own words ("deep navy and stadium white with one warm accent"), so
// the lookup matches the longest palette key the text contains — never a silent fallback to two greys.
export function paletteHexes(name = '') {
  const text = String(name || '').toLowerCase();
  let best = null;
  for (const key of Object.keys(PRECISION.colors.palettes)) {
    if (text.includes(key.toLowerCase()) && (!best || key.length > best.length)) best = key;
  }
  return best ? PRECISION.colors.palettes[best] : null;
}

const pick = (list, text, fallback) => {
  for (const row of list) if (row.when && row.when.test(text)) return row;
  return null;
};

// The measures for one build. `text` is the idea plus the preset's own words, so a brief can trigger a
// rule just like the person's sentence can. Nothing here reads the network or a clock.
export function measuresFor({ idea = '', presetId = null, emptySpace = 'none', aspect = '1:1', presetText = '' } = {}) {
  // The brief's own words count as an instruction too: a preset that says «hard floodlights from behind»
  // must produce 135° hard, not the 45° soft default. The person's sentence is read first.
  const text = `${String(idea || '')} ${String(presetText || '')}`;
  const id = presetId || null;
  const k = pick(PRECISION.lighting.kelvin, text, null) || { k: PRECISION.lighting.defaultKelvin, why: 'افتراضي: نهار عادي' };
  const angle = pick(PRECISION.lighting.angle, text, null) || { deg: PRECISION.lighting.defaultAngle, why: 'افتراضي: ضوء رئيسي ٤٥°' };
  const quality = pick(PRECISION.lighting.quality, text, null) || PRECISION.lighting.quality[0];
  const lens = pick(PRECISION.camera.lens, text, null) || { mm: PRECISION.camera.defaultLens, why: 'افتراضي: ٥٠mm' };
  const shutter = pick(PRECISION.camera.shutter, text, null) || { s: PRECISION.camera.defaultShutter, why: 'افتراضي: ١/١٢٥' };
  const aperture = (id && PRECISION.camera.aperture[id]) || PRECISION.camera.defaultAperture;
  const contrast = (id && PRECISION.lighting.contrastStops[id]) || 1;
  const negative = (id && PRECISION.composition.negativeSpacePct[id]) || PRECISION.composition.defaultNegativeSpace;
  const blur = (id && PRECISION.background.blurPx[id]) || PRECISION.background.defaultBlurPx;
  const scale = (id && PRECISION.subject.scalePct[id]) || PRECISION.subject.defaultScalePct;
  const band = PRECISION.composition.headlineBandPct[emptySpace] || 0;

  return {
    'lighting.kelvin': { value: k.k, unit: UNITS.kelvin, from: 'rule', why: k.why },
    'lighting.angle': { value: angle.deg, unit: UNITS.angle, from: 'rule', why: angle.why },
    'lighting.quality': { value: quality.deg, unit: UNITS.deg, from: 'rule', why: quality.why, id: quality.id },
    'lighting.contrast': { value: contrast, unit: UNITS.stops, from: 'preset', why: `نسبة الإضاءة للظل ${contrast}:1` },
    'camera.lens': { value: lens.mm, unit: UNITS.lens, from: 'rule', why: lens.why },
    'camera.aperture': { value: aperture, unit: UNITS.aperture, from: 'preset', why: `فتحة f/${aperture}` },
    'camera.shutter': { value: shutter.s, unit: UNITS.shutter, from: 'rule', why: shutter.why },
    'composition.headline': { value: band, unit: UNITS.pct, from: emptySpace === 'none' ? 'default' : 'you', why: band ? `شريط العنوان ${band}% من الارتفاع` : 'مفيش شريط عنوان' },
    'composition.margin': { value: PRECISION.composition.marginPct, unit: UNITS.pct, from: 'default', why: `هامش ${PRECISION.composition.marginPct}% من الضلع الأقصر` },
    'composition.negative': { value: negative, unit: UNITS.pct, from: 'preset', why: `مساحة سلبية ${negative}%` },
    'colors.hex': { value: null, unit: UNITS.hex, from: 'rule', why: 'الألوان من البريف' },
    'background.blur': { value: blur, unit: UNITS.blur, from: 'preset', why: `بلور خلفية ${blur}px على الحجم النهائي` },
    'background.luminance': { value: PRECISION.background.defaultLuminance, unit: UNITS.pct, from: 'default', why: 'سطوع خلفية ٥٠٪ — العنوان يفضل مقروء' },
    'subject.scale': { value: scale, unit: UNITS.pct, from: 'preset', why: `الموضوع بياخد ${scale}% من ارتفاع الكادر` },
    aspect
  };
}

// The sentence a section gets, in English, with its numbers inside it. This is what the provider reads.
export function measureSentence(sectionId, measures, paletteName = '') {
  const m = measures || {};
  const g = (k) => m[k] || {};
  switch (sectionId) {
    case 'lighting': {
      const q = g('lighting.quality');
      return `lighting: ${q.id === 'hard' ? 'hard' : 'soft'} key light at ${g('lighting.angle').value}° from camera, ${g('lighting.kelvin').value}K, ${g('lighting.contrast').value}:1 key-to-fill`;
    }
    case 'camera':
      return `camera: ${g('camera.lens').value}mm, f/${g('camera.aperture').value}, ${g('camera.shutter').value}s, ISO ${PRECISION.camera.iso}`;
    case 'composition':
      return `composition: subject fills ${g('subject.scale').value}% of frame height, ${g('composition.margin').value}% margin on the short side${g('composition.headline').value ? `, headline band in the top ${g('composition.headline').value}%` : ''}, ${g('composition.negative').value}% negative space`;
    case 'background':
      return `background: ${g('background.blur').value}px gaussian blur at final size, ${g('background.luminance').value}% luminance`;
    case 'colors': {
      const measured = m['colors.hex'];
      const hexes = (measured && measured.from === 'measured' && measured.value)
        ? String(measured.value).split(/[\s,]+/).filter(Boolean)
        : (paletteHexes(paletteName) || PRECISION.colors.fallbackHex);
      return `colour palette: ${hexes.join(', ')} at ${PRECISION.colors.coveragePct.dominant}/${PRECISION.colors.coveragePct.secondary}${hexes[2] ? `/${PRECISION.colors.coveragePct.accent}` : ''} coverage`;
    }
    case 'subject':
      return `subject scale: ${g('subject.scale').value}% of frame height`;
    default:
      return '';
  }
}

// What the panel shows next to a section: the numbers, with their units, and where each came from.
export function measureLabels(sectionId, measures, paletteName = '') {
  const m = measures || {};
  const out = [];
  const add = (id, text) => { const r = m[id]; if (r && r.value !== null && r.value !== undefined) out.push({ id, text, from: r.from, why: r.why }); };
  if (sectionId === 'lighting') {
    add('lighting.kelvin', `${m['lighting.kelvin'].value}K`);
    add('lighting.angle', `${m['lighting.angle'].value}°`);
    add('lighting.quality', `${m['lighting.quality'].id} ${m['lighting.quality'].value}°`);
    add('lighting.contrast', `${m['lighting.contrast'].value}:1`);
  }
  if (sectionId === 'camera') {
    add('camera.lens', `${m['camera.lens'].value}mm`);
    add('camera.aperture', `f/${m['camera.aperture'].value}`);
    add('camera.shutter', `${m['camera.shutter'].value}s`);
  }
  if (sectionId === 'composition') {
    add('subject.scale', `${m['subject.scale'].value}%`);
    add('composition.margin', `${m['composition.margin'].value}%`);
    add('composition.headline', `${m['composition.headline'].value}%`);
    add('composition.negative', `${m['composition.negative'].value}%`);
  }
  if (sectionId === 'background') {
    add('background.blur', `${m['background.blur'].value}px`);
    add('background.luminance', `${m['background.luminance'].value}%`);
  }
  if (sectionId === 'colors') {
    const meas = m['colors.hex'];
    if (meas && meas.from === 'measured' && meas.value) out.push({ id: 'colors.hex', text: String(meas.value), from: 'measured', why: meas.why });
    else {
      const hexes = paletteHexes(paletteName);
      if (hexes) out.push({ id: 'colors.hex', text: hexes.join(' '), from: 'rule', why: 'ألوان البريف بالهيكس' });
    }
  }
  return out;
}
