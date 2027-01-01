// Every retouch slider says what it changes, with a number and a unit, and the number it says is the
// number the engine applies. These checks read the mapping and the engine source, not a screenshot.
import { readFileSync } from 'node:fs';
import { describeControl, FILTER_UNITS, ADJUST_UNITS, LOCAL_UNITS, MASK_UNITS, LAYER_UNITS } from '../js/engines/retouch-units.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

// 1 · every control in both panels has a unit line
const ids = Object.keys({ ...FILTER_UNITS, ...ADJUST_UNITS, ...LOCAL_UNITS, ...MASK_UNITS, ...LAYER_UNITS });
const missing = ids.filter((id) => !describeControl(id, 40));
check('1 · كل مقبض ليه سطر وحدة', missing.length === 0, `${ids.length} control`);
check('2 · ومفيش سطر فاضي', ids.every((id) => describeControl(id, 40).text.length > 3 && describeControl(id, 40).formula.length > 8));

// 3 · the numbers are the engine's own numbers
check('3 · بلور ٤٠ = نصف قطر ٢٠px', /20px/.test(describeControl('fl-blur', 40).text), describeControl('fl-blur', 40).text);
check('4 · جلو ٥٠ = هالة ٢٠px', /20px/.test(describeControl('fl-glow', 50).text), describeControl('fl-glow', 50).text);
check('5 · دينويز بقى ٣ مراحل', /1 ×/.test(describeControl('fl-denoise', 20).text) && /2 ×/.test(describeControl('fl-denoise', 50).text) && /3 ×/.test(describeControl('fl-denoise', 90).text), [20, 50, 90].map((v) => describeControl('fl-denoise', v).text).join(' · '));
check('6 · فينييت بيقول الشفافية والمدى', /opacity/.test(describeControl('fl-vignette', 60).text) && /25%→72%/.test(describeControl('fl-vignette', 60).text), describeControl('fl-vignette', 60).text);
check('7 · موشن بيقول المسافة والزاوية', /travel/.test(describeControl('fl-motion', 30).text) && /°/.test(describeControl('fl-motion-angle', 45).text));
check('8 · التباين بيقول المعامل', /factor/.test(describeControl('adj-contrast', 50).text), describeControl('adj-contrast', 50).text);
check('9 · الكلفن/الليفلز بيقولوا الأرقام', /γ/.test(describeControl('lv-gamma', 1.4).text) && /→ 0/.test(describeControl('lv-inBlack', 12).text));

// 10 · the three fixes are in the engine, not only in the wording
const engine = readFileSync(new URL('../js/engines/filter-engine.js', import.meta.url), 'utf8');
check('10 · دينويز ٣ مراحل في الكود', /strength <= 33 \? 1 : strength <= 66 \? 2 : 3/.test(engine));
check('11 · هالة الجلو بالبكسل مش بمقاس الكانفس', /Math\.min\(1, amount\) \* 40/.test(engine) && !/Math\.max\(w, h\) \/ 90/.test(engine));
check('12 · مضاعف الكلاريتي ١٫٢ اتشال', !/\* 1\.2/.test(engine) && /const k = amount \/ 100;/.test(engine));

// 13 · the panels pass a description element for every slider they render
const filters = readFileSync(new URL('../js/ui/sheets/filters-sheet.js', import.meta.url), 'utf8');
const adjust = readFileSync(new URL('../js/ui/sheets/adjust-sheet.js', import.meta.url), 'utf8');
const countSliders = (src) => (src.match(/slider\(\{/g) || []).length;
const countDesc = (src) => (src.match(/desc: ''/g) || []).length;
check('13 · كل سلايدر في الفلاتر ليه سطر وصف', countSliders(filters) === countDesc(filters), `${countSliders(filters)} sliders`);
check('14 · وكل سلايدر في التعديلات ليه سطر وصف', countSliders(adjust) === countDesc(adjust), `${countSliders(adjust)} sliders`);
check('15 · مفيش «قوة» لوحدها في اللوحتين', !/(label: t\('strength'\)|label: L\('قوة')/.test(filters + adjust));

// 16 · the region edits, the wand and the layer effects carry units too
check('16 · التعديل الموضعي بيقول الوحدات', /20px blur inside the region/.test(describeControl('le-blur', 40).text) && /mask feather/.test(describeControl('le-feather', 12).text), describeControl('le-blur', 40).text);
check('17 · التسامح بقى مسافة لون', /colour distance ≤ 69 of 441/.test(describeControl('bg-tol', 40).text), describeControl('bg-tol', 40).text);
check('18 · الطبقات بتقول px و٪', /px shadow blur/.test(describeControl('fx-shadow-blur', 18).text) && /% glow opacity/.test(describeControl('fx-glow-opacity', 80).text), describeControl('fx-shadow-blur', 18).text);

// 19 · every slider in the three panels has a description element and a binding
const localEdit = readFileSync(new URL('../js/ui/sheets/local-edit-sheet.js', import.meta.url), 'utf8');
const maskSheet = readFileSync(new URL('../js/ui/sheets/mask-sheet.js', import.meta.url), 'utf8');
const layersSheet = readFileSync(new URL('../js/ui/sheets/layers-sheet.js', import.meta.url), 'utf8');
for (const [name, src] of [['التعديل الموضعي', localEdit], ['الماسك', maskSheet], ['الطبقات', layersSheet]]) {
  check(`19 · ${name}: كل سلايدر ليه وصف وربط`, countSliders(src) === countDesc(src) && /bindDesc\(root, id/.test(src), `${countSliders(src)} sliders`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
