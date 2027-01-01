// Precision mode: every section answers with a number and a unit, the number comes from a written rule,
// and the prompt the provider reads carries it. These checks read the engine, not the panel.
import { buildImagePrompt, PACK } from '../js/engines/prompt-builder.js';
import { PRECISION, PARAMETERS, measuresFor, paletteHexes, UNITS } from '../js/engines/precision-lexicon.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const arabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));

const r = buildImagePrompt({ idea: 'بوستر مباراة كورة في استاد بالليل', presetId: 'sports-matchday', aspect: '4:5', emptySpace: 'top', provider: 'worker-flux' });

// 1 · every declared parameter has a value with a unit
const missing = PARAMETERS.filter((p) => {
  const m = r.measures[p.id];
  return !m || m.value === null || m.value === undefined;
}).map((p) => p.id);
check('1 · كل بارامتر معلن ليه قيمة', missing.length === 0, missing.join(', ') || `${PARAMETERS.length} parameter`);

// 2 · every value carries its unit and a reason
const noUnit = PARAMETERS.filter((p) => !String(r.measures[p.id].unit || '').length).map((p) => p.id);
const noWhy = PARAMETERS.filter((p) => !String(r.measures[p.id].why || '').length).map((p) => p.id);
check('2 · كل قيمة ليها وحدة', noUnit.length === 0, noUnit.join(', '));
check('3 · وكل قيمة ليها سبب مكتوب', noWhy.length === 0, noWhy.join(', '));

// 4 · the numbers reach the text the provider reads
check('4 · الكلفن داخل البرومبت', /5600K/.test(r.prompt), r.prompt.match(/\d+K/)?.[0]);
check('5 · العدسة والفتحة داخل البرومبت', /200mm/.test(r.prompt) && /f\/2\.8/.test(r.prompt));
check('6 · اتجاه الضوء بالدرجة داخل البرومبت', /135°/.test(r.prompt));
check('7 · نسبة المساحات داخل البرومبت', /8% margin/.test(r.prompt) && /top 33%/.test(r.prompt));
check('8 · الخلفية بالبكسل والنسبة', /8px/.test(r.prompt) && /50% luminance/.test(r.prompt));

// 9 · a palette named by the brief becomes real hex, never an invented one
check('9 · ألوان البريف بقت هيكس حقيقي', /#0B1B33/.test(r.prompt) && r.measures['colors.hex'].value.includes('#0B1B33'), r.measures['colors.hex'].value);

// 10 · the brief's own words drive the rules, not just the person's sentence
const hard = measuresFor({ idea: 'مشهد هادي', presetId: 'sports-matchday', presetText: 'hard floodlights from behind' });
check('10 · كلام البريف بيحرّك القاعدة', hard['lighting.angle'].value === 135 && hard['lighting.quality'].id === 'hard', `${hard['lighting.angle'].value}° ${hard['lighting.quality'].id}`);

// 11 · same input twice, same numbers (no clock, no random)
const a = buildImagePrompt({ idea: 'a coffee cup at dawn', presetId: 'product-shot', aspect: '1:1', provider: 'worker-flux' });
const b = buildImagePrompt({ idea: 'a coffee cup at dawn', presetId: 'product-shot', aspect: '1:1', provider: 'worker-flux' });
check('11 · نفس المدخل = نفس الأرقام', JSON.stringify(a.measures) === JSON.stringify(b.measures));

// 12 · precision can be switched off, and then there are no numbers
const plain = buildImagePrompt({ idea: 'a coffee cup at dawn', presetId: 'product-shot', aspect: '1:1', provider: 'worker-flux', precision: false });
check('12 · الوضع العادي من غير أرقام', plain.measures === null && !/\d+K/.test(plain.prompt), plain.prompt.slice(0, 60));

// 13 · a measured value wins over a rule and says so
const measured = buildImagePrompt({ idea: 'a coffee cup at dawn', presetId: 'product-shot', aspect: '1:1', provider: 'worker-flux', measured: { 'lighting.kelvin': { value: 3200 } } });
check('13 · القيمة المقاسة من صورة بتغلب القاعدة', measured.measures['lighting.kelvin'].value === 3200 && measured.measures['lighting.kelvin'].from === 'measured');

// 14 · still English, still inside the provider's budget
check('14 · صفر عربي في البرومبت', !arabic(r.prompt));
check('15 · ولسه جوه ميزانية المزوّد', r.chars <= r.maxChars, `${r.chars}/${r.maxChars}`);

// 16 · nothing is marked proven by hand
const provenByHand = Object.values(PRECISION).some((v) => v && typeof v === 'object' && v.proven === true);
check('16 · مفيش بارامتر متوسم «مثبت» بإيدي', provenByHand === false, 'the proof file decides, not this table');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
