// The prompt now follows the seven-section structure from the person's guide: medium, subject,
// composition, background, lighting, texture, constraints — with the format's real aspect ratio and its
// own exclusions. The scoring reads an eye path (Z for advertising, F for information-dense) instead of
// a vague "balance".
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setCacheEnabled(false);
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const x = document.querySelector('#fr-close, #first-run button'); if (x) x.click(); });

const out = await p.evaluate(async () => {
  const pr = await import('./js/engines/cinematic-prompt.js');
  const dir = await import('./js/engines/cinematic-directions.js');
  const mk = (formatId) => dir.generateDirections({ formatId, genreId: 'horror', roles: { lighting: [{ name: 'x' }] }, seed: 4 }).directions[0];
  const build = (formatId, provider = 'pollinations') => pr.buildPrompt(mk(formatId), { provider, formatId, genreId: 'horror' });

  const poster = build('film-poster');
  const title = build('title-card');
  const square = build('social-poster');
  const flux = build('film-poster', 'flux-schnell');
  const scorePoster = pr.scoreDirection(mk('film-poster'), { genreId: 'horror', formatId: 'film-poster' });
  const scoreTitle = pr.scoreDirection(mk('title-card'), { genreId: 'horror', formatId: 'title-card' });

  return {
    sections: pr.SECTIONS.map((s) => s.key),
    poster: { count: poster.sectionCount, keys: poster.sections.map((s) => s.key), prompt: poster.prompt, ratio: poster.ratio, exclusions: poster.exclusions, chars: poster.chars, maxChars: poster.maxChars },
    title: { ratio: title.ratio, prompt: title.prompt },
    square: { ratio: square.ratio },
    flux: { negativesSupported: flux.negativesSupported, negative: flux.negative },
    eyePoster: scorePoster.criteria.find((c) => c.id === 'eye-path'),
    eyeTitle: scoreTitle.criteria.find((c) => c.id === 'eye-path'),
    hasBalanceCriterion: scorePoster.criteria.some((c) => c.id === 'balance'),
    criteriaCount: scorePoster.criteria.length
  };
});

check('the seven sections exist and are named', out.sections.length === 7 && out.sections.join(',') === 'medium,subject,composition,background,lighting,texture,constraints', out.sections.join(' · '));
check('a generated prompt carries all seven sections', out.poster.count === 7 && out.poster.keys.join(',') === out.sections.join(','), `${out.poster.count}/7`);
check('the poster gets a vertical 2:3 ratio, not a square', out.poster.ratio === '2:3 vertical', out.poster.ratio);
check('a title card gets a 16:9 ratio', out.title.ratio === '16:9 horizontal', out.title.ratio);
check('a social poster gets a square ratio', out.square.ratio === '1:1 square', out.square.ratio);
check('the ratio is written inside the prompt text', out.poster.prompt.includes('2:3 vertical aspect ratio'), out.poster.prompt.slice(-120));
check('the format brings its own exclusions on top of the base three', out.poster.exclusions.length >= 5 && out.poster.exclusions.includes('no random text') && out.poster.exclusions.includes('no invented credits'), out.poster.exclusions.join(' · '));
check('the exclusions are written inside the prompt too', /no random text/.test(out.poster.prompt) && /no watermark/.test(out.poster.prompt));
check('the prompt still fits the provider limit', out.poster.chars <= out.poster.maxChars, `${out.poster.chars}/${out.poster.maxChars}`);
check('a provider without negative support gets no negative list', out.flux.negativesSupported === false && out.flux.negative === '');
check('the advertising format is judged on a Z eye path', out.eyePoster && /Z/.test(out.eyePoster.ar) && /Z-flow/.test(out.eyePoster.why), out.eyePoster && out.eyePoster.ar);
check('the information-dense format is judged on an F eye path', out.eyeTitle && /F/.test(out.eyeTitle.ar) && /F-flow/.test(out.eyeTitle.why), out.eyeTitle && out.eyeTitle.ar);
check('the vague balance criterion is gone', out.hasBalanceCriterion === false && out.criteriaCount === 12);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
