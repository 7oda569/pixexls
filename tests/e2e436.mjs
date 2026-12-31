// The cinematic studio, part 2: the knowledge library. Twelve formats, eleven genres, each with a real
// visual language and criteria — and the "closest to your taste" list computed from the person's own
// saved references, not from a default. The test reads the data, then reads the panel.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

const data = await p.evaluate(async () => {
  const k = await import('./js/engines/cinematic-knowledge.js');
  const refs = await import('./js/engines/design-references.js');
  const weights = refs.tasteWeights();
  return {
    formats: k.FORMATS.length,
    genres: k.GENRES.length,
    everyFormatComplete: k.FORMATS.every((f) => f.purpose && f.structure.length >= 3 && f.criteria.length >= 2 && f.palette && f.lighting && f.type && f.principles.length >= 2),
    everyGenreComplete: k.GENRES.every((g) => g.language && g.palette && g.lighting && g.type && g.principles.length >= 2),
    rec: k.recommend(weights, 5),
    weightsTop: weights.slice(0, 3)
  };
});
check('twelve formats', data.formats === 12, String(data.formats));
check('eleven genres', data.genres === 11, String(data.genres));
check('every format carries its language, criteria and palette', data.everyFormatComplete === true);
check('every genre carries its language, palette and type', data.everyGenreComplete === true);
check('the recommendation is computed from the person’s references', data.rec.length === 5 && data.rec[0].fit > 0.8, data.rec.map((r) => `${r.ar} ${Math.round(r.fit * 100)}%`).join(' · '));
check('the top of the list matches their taste', ['film-poster', 'social-poster', 'mystery'].includes(data.rec[0].id), data.rec[0].id);

// The panel: the library is browsable and a format explains itself when chosen.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('cinematic'));
await new Promise((r) => setTimeout(r, 900));
const panel = await p.evaluate(() => {
  const body = document.querySelector('#sheet-body');
  const text = (body && body.textContent) || '';
  return {
    hasFormatSelect: !!document.querySelector('#cn-format'),
    hasGenreSelect: !!document.querySelector('#cn-genre'),
    formatOptions: document.querySelectorAll('#cn-format option').length - 1,
    genreOptions: document.querySelectorAll('#cn-genre option').length - 1,
    mentionsTaste: /الأنسب لذوقك|Closest to your taste/.test(text),
    showsFitPercent: /%/.test(text)
  };
});
check('the panel lists the formats and the genres', panel.formatOptions === 12 && panel.genreOptions === 11, `${panel.formatOptions} · ${panel.genreOptions}`);
check('the panel shows what fits the person’s taste', panel.mentionsTaste && panel.showsFitPercent);

const explained = await p.evaluate(async () => {
  const sel = document.querySelector('#cn-format');
  sel.value = 'film-poster';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const info = (document.querySelector('#cn-format-info') || {}).textContent || '';
  const gsel = document.querySelector('#cn-genre');
  gsel.value = 'horror';
  gsel.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const ginfo = (document.querySelector('#cn-genre-info') || {}).textContent || '';
  return { info, ginfo };
});
check('a format explains itself when chosen', /التكوين|Structure/.test(explained.info) && /المعايير|Criteria/.test(explained.info), explained.info.slice(0, 90));
check('a genre explains its visual language', /إضاءة|Lighting/.test(explained.ginfo) && explained.ginfo.length > 40, explained.ginfo.slice(0, 90));

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
