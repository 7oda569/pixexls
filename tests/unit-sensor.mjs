// The sensor's arithmetic, on numbers built by hand: a picture that matches what was asked, one that
// misses it, and the rules that decide when a gap is still close.
import { compareToPrompt, describeSensor, suggestFix, SENSOR_RULES } from '../js/engines/generation-sensor.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const asked = {
  'lighting.kelvin': { value: 5600, unit: 'K' },
  'lighting.angle': { value: 135, unit: '°' },
  'lighting.quality': { value: 60, unit: '°', id: 'soft' },
  'lighting.contrast': { value: 1, unit: 'stops' },
  'background.luminance': { value: 50, unit: '%' },
  'subject.scale': { value: 45, unit: '%' },
  'colors.hex': { value: '#2b4a6f', unit: 'hex' }
};
const near = {
  'lighting.kelvin': { value: 5800 }, 'lighting.angle': { value: 140 },
  'lighting.quality': { value: 60, id: 'soft' }, 'lighting.contrast': { value: 1.2 },
  'background.luminance': { value: 52 }, 'subject.scale': { value: 47 },
  'colors.hex': { value: '#33507a #aa0000' }
};
const far = {
  'lighting.kelvin': { value: 3200 }, 'lighting.angle': { value: 20 },
  'lighting.quality': { value: 8, id: 'hard' }, 'lighting.contrast': { value: 3.5 },
  'background.luminance': { value: 90 }, 'subject.scale': { value: 10 },
  'colors.hex': { value: '#d4a017' }
};

const good = compareToPrompt(asked, near);
check('1 · صورة قريبة: الحكم قريب', good.verdict === 'close' && good.farCount === 0, `${good.closeCount}/${good.total}`);
check('2 · وكل صف فيه المطلوب واللي طلع والفرق', good.rows.every((r) => r.required !== '' && r.actual !== ''), JSON.stringify(good.rows[0]));
check('3 · الفرق محسوب على اللي البرومبت طلبه', good.rows.find((r) => r.key === 'lighting.kelvin').delta === 3.6, String(good.rows.find((r) => r.key === 'lighting.kelvin').delta));

const bad = compareToPrompt(asked, far);
check('4 · صورة بعيدة: الحكم بعيد وبعدد', bad.verdict === 'far' && bad.farCount >= 5, `${bad.farCount}/${bad.total}`);
check('5 · والزاوية بتتحسب على أقرب طريق (١٣٥° و٢٠° = ١١٥°)', bad.rows.find((r) => r.key === 'lighting.angle').delta === 115, String(bad.rows.find((r) => r.key === 'lighting.angle').delta));
check('6 · واللون بيتقارن بأقرب لون في الصورة', bad.rows.find((r) => r.key === 'colors.hex').actual === '#d4a017', bad.rows.find((r) => r.key === 'colors.hex').actual);

const partial = compareToPrompt(asked, { 'lighting.kelvin': { value: 5600 } });
check('7 · القيمة اللي مفيش لها قياس بتتكتب «—» ومش بتعدّي', partial.rows.find((r) => r.key === 'lighting.angle').actual === '—' && partial.verdict === 'far');

const none = compareToPrompt({}, near);
check('8 · برومبت من غير قيم = صفر صفوف', none.total === 0, String(none.total));

check('9 · الجملة بتقول العدد من الإجمالي', /5|6|7/.test(describeSensor(bad)), describeSensor(bad));
check('10 · الاقتراح بيتكلم عن أكبر فرق', suggestFix(bad).length > 10, suggestFix(bad).slice(0, 60));
check('11 · ومفيش اقتراح لما تكون قريبة', suggestFix(good) === '');
check('12 · التحذير بيقول إن المزوّد مش ثابت', /٧٩٪|مش ثابت/.test(bad.caveat), bad.caveat.slice(0, 50));
check('13 · كل قاعدة ليها سبب مكتوب', Object.values(SENSOR_RULES).every((r) => r.why && r.why.length > 5));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
