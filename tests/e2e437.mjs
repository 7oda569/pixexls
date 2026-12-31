// The cinematic studio, part 3: the direction generator. The promise is "3-5 directions that really
// differ" — so the test checks that no two share a composition strategy, that each one explains all of
// its parts, that a reference the person supplied is credited, and that the same press gives the same
// directions while a second press gives a different set.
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

const engine = await p.evaluate(async () => {
  const m = await import('./js/engines/cinematic-directions.js');
  const roles = { character: [{ name: 'بورتريه' }], lighting: [{ name: 'إضاءة سينمائية' }], color: [{ name: 'بالِت دافي' }] };
  const a = m.generateDirections({ formatId: 'film-poster', genreId: 'horror', roles, seed: 1 });
  const b2 = m.generateDirections({ formatId: 'film-poster', genreId: 'horror', roles, seed: 1 });
  const c = m.generateDirections({ formatId: 'film-poster', genreId: 'horror', roles, seed: 2 });
  const empty = m.generateDirections({ formatId: 'nope', genreId: 'horror', roles });
  const fields = ['idea', 'metaphor', 'composition', 'focalPoint', 'characterPlacement', 'background', 'palette', 'lighting', 'typography', 'emotion'];
  return {
    count: a.count,
    distinct: a.distinct,
    strategies: a.directions.map((d) => d.strategy),
    allComplete: a.directions.every((d) => fields.every((f) => d[f] && String(d[f]).length > 3)),
    creditsReference: a.directions.some((d) => d.leansOn.includes('lighting')) && a.directions.some((d) => /إضاءة سينمائية/.test(d.lighting)),
    sameSeedSame: JSON.stringify(a.directions.map((d) => d.strategy)) === JSON.stringify(b2.directions.map((d) => d.strategy)),
    differentSeedDiffers: JSON.stringify(a.directions.map((d) => d.strategy)) !== JSON.stringify(c.directions.map((d) => d.strategy)),
    unknownRefused: empty.ok === false && empty.reason === 'unknownFormatOrGenre'
  };
});
check('five directions are produced', engine.count === 5, String(engine.count));
check('no two directions share a composition strategy', engine.distinct === true, engine.strategies.join(','));
check('every direction explains all of its parts', engine.allComplete === true);
check('a reference the person supplied is credited', engine.creditsReference === true);
check('the same press gives the same directions', engine.sameSeedSame === true);
check('a second press gives a different set', engine.differentSeedDiffers === true);
check('an unknown format is refused, not guessed', engine.unknownRefused === true);

// And from the panel, with the format and genre chosen there.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('cinematic'));
await new Promise((r) => setTimeout(r, 900));
const ui = await p.evaluate(async () => {
  const setSel = (id, v) => { const el = document.querySelector(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
  setSel('#cn-format', 'film-poster');
  setSel('#cn-genre', 'horror');
  await new Promise((r) => setTimeout(r, 300));
  const btn = document.querySelector('#cn-gen');
  if (!btn) return { error: 'no generate button' };
  btn.click();
  await new Promise((r) => setTimeout(r, 700));
  const box = document.querySelector('#cn-directions');
  const note = document.querySelector('#cn-gen-note');
  return {
    blocks: box ? box.children.length : 0,
    text: box ? box.textContent.replace(/\s+/g, ' ') : '',
    note: note ? note.textContent.replace(/\s+/g, ' ') : ''
  };
});
check('the panel generates directions with its own button', ui.blocks === 5, `${ui.blocks} direction cards`);
check('each card shows the idea, the composition and the palette', /الفكرة/.test(ui.text) && /التكوين/.test(ui.text) && /البالِت/.test(ui.text), ui.text.slice(0, 90));
check('the panel says how many and that they differ', /\d/.test(ui.note) && /مختلفين/.test(ui.note), ui.note.slice(0, 90));

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
