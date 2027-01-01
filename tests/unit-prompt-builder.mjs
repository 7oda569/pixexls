// The twelve checks the prompt-engine spec asks for. Every one runs against the real module, and the
// ones that could pass by accident (an empty result, a call that never happened) assert the opposite.
import { buildImagePrompt, parseIdea, aspectFor, toProviderParams, lintPrompt, explain, toPositive, PACK } from '../js/engines/prompt-builder.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const arabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));

// 1
const empty = buildImagePrompt({ idea: '' });
check('1 · an empty idea is refused by name, not by exception', empty.ok === false && empty.reason === 'emptyIdea' && empty.message_ar.length > 5, empty.reason);

// 2
const arabicIdea = buildImagePrompt({ idea: 'بوستر مباراة كورة، إضاءة استاد بالليل، مساحة فاضية فوق', presetId: 'sports-matchday', provider: 'worker-flux' });
check('2 · an Arabic idea produces a prompt with zero Arabic letters', arabicIdea.ok && !arabic(arabicIdea.prompt), arabicIdea.prompt.slice(0, 70));

// 3
const p45 = aspectFor('4:5', 'pollinations-sana');
check('3 · 4:5 on Pollinations is 686×858 and under the pixel cap', p45.width === 686 && p45.height === 858 && p45.width * p45.height <= 589824, `${p45.width}×${p45.height} = ${p45.width * p45.height}px`);

// 4
const w45 = aspectFor('4:5', 'worker-flux');
const w45r = buildImagePrompt({ idea: 'a coffee cup on a wooden table at dawn', aspect: '4:5', provider: 'worker-flux' });
check('4 · 4:5 on the Worker is 1024×1024 and warns about the crop', w45.width === 1024 && w45.height === 1024 && w45.exact === false && w45r.warnings.some((w) => w.id === 'aspect-not-supported'), w45.note);

// 5
const neg = toPositive('a plain wall, no text, no watermark');
check('5 · a negative becomes a positive request, and says it was rewritten', neg.changed && !/\bno\b/i.test(neg.text) && /plain|clean/i.test(neg.text), neg.text);

// 6
const sports = buildImagePrompt({ idea: 'بوستر مباراة كورة في استاد بالليل', presetId: 'sports-matchday', provider: 'worker-flux' });
check('6 · the sports preset asks for no scoreboard text and no team names', !/scoreboard|team name|club name/i.test(sports.prompt), sports.prompt.slice(0, 80));

// 7
const longIdea = 'a cinematic product photograph of a matte black perfume bottle on a stone plinth in a dark studio with a single hard rim light from the left and a deep shadow falling to the right, shot on a 100mm macro lens at f4, the bottle label facing camera, deep navy background with a soft gradient, generous negative space above for a headline, no text, no watermark, ultra detailed, masterpiece, trending on artstation, ' .repeat(3);
const long = buildImagePrompt({ idea: longIdea, presetId: 'product-shot', provider: 'pollinations-sana' });
const firstSection = long.ok ? long.sections[0] : null;
check('7 · a 900-character idea is trimmed to the provider budget, and the first section survives', long.ok && long.chars <= long.maxChars && long.chars <= 700 && !!firstSection, `${long.chars}/${long.maxChars} · first: ${firstSection && firstSection.id}`);

// 8
const a = buildImagePrompt({ idea: 'a red cube on a white table', presetId: 'product-shot', provider: 'pollinations-sana', seed: 42 });
const b = buildImagePrompt({ idea: 'a red cube on a white table', presetId: 'product-shot', provider: 'pollinations-sana', seed: 42 });
const ua = toProviderParams(a.prompt, 'pollinations-sana', a.aspect);
const ub = toProviderParams(b.prompt, 'pollinations-sana', b.aspect);
check('8 · the same idea twice gives the same URL character for character', ua.url === ub.url && ua.url.includes(encodeURIComponent(a.prompt).slice(0, 20)), ua.url.slice(0, 60));

// 9
const realFetch = globalThis.fetch;
let fetched = 0;
globalThis.fetch = (...args) => { fetched += 1; return realFetch(...args); };
try {
  parseIdea('بوستر قهوة');
  buildImagePrompt({ idea: 'بوستر قهوة دافئة على ترابيزة خشب', presetId: 'editorial', provider: 'worker-flux' });
  aspectFor('9:16', 'pollinations-sana');
  lintPrompt('a photograph of a cup', 'worker-flux');
  explain(buildImagePrompt({ idea: 'a cup on a table', provider: 'worker-flux' }));
  toProviderParams('a cup', 'pollinations-sana', { width: 768, height: 768 });
} finally {
  globalThis.fetch = realFetch;
}
check('9 · no function in the builder touches the network', fetched === 0, `${fetched} fetch calls`);

// 10
const cinematic = await import('../js/engines/cinematic-prompt.js');
const dirs = await import('../js/engines/cinematic-directions.js');
const dir = dirs.generateDirections({ formatId: 'film-poster', genreId: 'horror', roles: { lighting: [{ name: 'x' }] }, seed: 4 }).directions[0];
const old = cinematic.buildPrompt(dir, { provider: 'pollinations', formatId: 'film-poster', genreId: 'horror' });
check('10 · the cinematic buildPrompt still returns its old shape', old.ok === true && typeof old.prompt === 'string' && Array.isArray(old.sections) && old.sections.length === 7 && Array.isArray(old.why), `${old.chars} chars · ${old.sections.length} sections`);

// 11
const ideas = [
  'بوستر مباراة كورة في استاد بالليل',
  'غلاف كتاب عن القهوة المختصة',
  'صورة منتج لعطر فخم على حجر',
  'بوستر فيلم رعب بضوء أحمر',
  'إعلان سيارة في صحراء وقت الغروب',
  'صورة بورتريه لشخص في الاستوديو',
  'غلاف ألبوم مينيمال بمساحة فاضية',
  'بوستر رياضي بلاعبين متقابلين',
  'صورة فنجان قهوة على ترابيزة خشب',
  'بوستر فيكتور بسيط بألوان ترابية'
];
const parsed = ideas.map((idea) => parseIdea(idea));
check('11 · ten real Arabic ideas all yield a subject', parsed.every((p) => p.subject && p.subject.length > 0), parsed.map((p) => p.subject).join(' · ').slice(0, 90));

// 12
const odd = aspectFor('2:5', 'pollinations-sana');
check('12 · an unknown ratio is flagged, not thrown', odd.exact === false && odd.note.length > 5 && odd.width > 0, odd.note);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
