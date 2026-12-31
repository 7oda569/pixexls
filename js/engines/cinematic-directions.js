// Direction generator (cinematic studio, part 3). It does not "imagine" anything: it combines the format
// the person picked, the genre's visual language, and the roles their references actually fill, into
// several directions that differ STRUCTURALLY — a different composition strategy each time, not the same
// layout in another colour. Every direction says which reference role it leaned on, so the reasoning is
// visible instead of mysterious.
//
// Deterministic: the same inputs and seed give the same directions, so a direction can be discussed,
// saved and compared. No model, no key, nothing leaves the device.

import { formatById, genreById } from './cinematic-knowledge.js';

// Five composition strategies. They are deliberately different in what carries the image: a person, a
// symbol, a place, the type itself, or two colours fighting.
const STRATEGIES = [
  {
    id: 'hero-subject',
    ar: 'البطل في النص',
    en: 'Hero in the centre',
    composition: 'الشخصية في نص الكادر، الكاميرا في مستوى العين، والخلفية بتتشال بالظل',
    focal: 'العين',
    typography: 'العنوان فوق أو تحت الشخصية، مش فوق وشها',
    usesRoles: ['character', 'face', 'lighting']
  },
  {
    id: 'symbol-teaser',
    ar: 'رمز بدل الحدوتة',
    en: 'A symbol instead of the story',
    composition: 'عنصر واحد صغير في فراغ كبير، والباقي سلبي',
    focal: 'الرمز نفسه',
    typography: 'كلمة واحدة أو رقم — وزن ثقيل ومساحة واسعة',
    usesRoles: ['style', 'composition']
  },
  {
    id: 'environment-scale',
    ar: 'المكان هو البطل',
    en: 'The place is the hero',
    composition: 'أفق واسع، الشخصية صغيرة في التلت التحتاني، مستويات عمق واضحة',
    focal: 'أقرب مصدر ضوء داخل المشهد',
    typography: 'العنوان في السماء/الفراغ، رفيع وواسع التباعد',
    usesRoles: ['background', 'lighting', 'composition']
  },
  {
    id: 'type-hero',
    ar: 'التايبوغرافي هو الصورة',
    en: 'The type is the image',
    composition: 'الكلمة هي الكادر: حجم كبير، مساحة سلبية حواليها، تفصيلة واحدة بس',
    focal: 'وزن الكلمة',
    typography: 'البطل — تباعد وحجم ووزن مدروس، ومفيش زخرفة بتاكل الحروف',
    usesRoles: ['typography', 'style']
  },
  {
    id: 'duotone-split',
    ar: 'لونان بيتقابلوا',
    en: 'Two colours in tension',
    composition: 'الكادر مقسوم أو متقابل بلونين، والشخصية على خط التقابل',
    focal: 'خط التقابل',
    typography: 'العنوان في النص الفاتح من الكادر',
    usesRoles: ['color', 'contrast', 'costume']
  }
];

// The emotional register each genre asks for, in the words a person would use.
const REGISTER = {
  drama: 'ثقيل وهادئ — العين هي الحدث',
  thriller: 'متوتر ومقلق — في حاجة على وشك تحصل',
  mystery: 'غامض ومكتوم — نص المعلومة مخفي بقصد',
  'sci-fi': 'بارد وضخم — الإنسان صغير قدام العالم',
  fantasy: 'مهيب ودافي — العالم أقدم من الشخصية',
  adventure: 'منطلق وواسع — في مكان لسه ما اتشافش',
  romance: 'قريب وناعم — التفاصيل الصغيرة هي الحكاية',
  historical: 'ملموس وقديم — الملمس بيقول الزمن',
  documentary: 'صادق ومباشر — الصورة حقيقية والنص واضح',
  comedy: 'مفتوح ومشرق — التعبير مبالغ واللون فاقع',
  horror: 'مضغوط ومظلم — حاجة واحدة غلط في الكادر'
};

function pick(arr, seed, salt = 0) {
  if (!arr.length) return null;
  return arr[(seed + salt) % arr.length];
}

// A small deterministic hash so the same seed always produces the same directions.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function generateDirections({ formatId = 'film-poster', genreId = 'drama', roles = {}, seed = 1, count = 5 } = {}) {
  const format = formatById(formatId);
  const genre = genreById(genreId);
  if (!format || !genre) return { ok: false, reason: 'unknownFormatOrGenre' };
  const s = hash(`${formatId}|${genreId}|${seed}`);
  const n = Math.max(3, Math.min(5, Number(count) || 5));
  // The strategies are rotated by the seed so a second press gives a different order, not a different
  // meaning: every direction is still structurally distinct.
  const rotated = STRATEGIES.map((_, i) => STRATEGIES[(i + (s % STRATEGIES.length)) % STRATEGIES.length]).slice(0, n);

  const directions = rotated.map((strategy, i) => {
    const roleHit = strategy.usesRoles.filter((r) => (roles[r] || []).length);
    const borrowed = roleHit.length ? roleHit : [];
    const paletteFrom = (roles.color || [])[0] || null;
    const lightingFrom = (roles.lighting || [])[0] || null;
    return {
      id: `${strategy.id}-${i + 1}`,
      strategy: strategy.id,
      title: strategy.ar,
      titleEn: strategy.en,
      idea: `${format.ar} ${genre.ar}: ${strategy.ar} — ${format.purpose}`,
      metaphor: pick([
        'الشخصية قدام عالم أكبر منها',
        'الرمز بيقول اللي الكلمة مش هتقوله',
        'الفراغ هو اللي بيعمل التوتر',
        'الضوء بيكشف حاجة واحدة بس'
      ], s, i),
      composition: strategy.composition,
      focalPoint: strategy.focal,
      characterPlacement: strategy.id === 'environment-scale' ? 'صغيرة في التلت التحتاني' : strategy.id === 'symbol-teaser' ? 'غالبًا مش موجودة' : 'نص الكادر',
      background: strategy.id === 'type-hero' ? 'ملمس أو لون واحد' : 'مستويات عمق + مصدر ضوء واحد',
      palette: paletteFrom ? `من مرجع اللون اللي انت حاططه (${paletteFrom.name || 'مرجع'})` : genre.palette,
      lighting: lightingFrom ? `من مرجع الإضاءة اللي انت حاططه (${lightingFrom.name || 'مرجع'})` : genre.lighting,
      typography: `${strategy.typography} · ${genre.type}`,
      emotion: REGISTER[genre.id] || genre.language,
      leansOn: borrowed,
      missing: strategy.usesRoles.filter((r) => !(roles[r] || []).length)
    };
  });

  // Distinctness is the promise: no two directions may share a composition strategy.
  const unique = new Set(directions.map((d) => d.strategy));
  return {
    ok: true,
    format: { id: format.id, ar: format.ar },
    genre: { id: genre.id, ar: genre.ar },
    seed,
    count: directions.length,
    distinct: unique.size === directions.length,
    directions
  };
}

// What the person should add to make the directions sharper — said plainly, never faked.
export function gapsFor(directions) {
  const missing = new Set();
  for (const d of directions) for (const m of d.missing) missing.add(m);
  return [...missing];
}
