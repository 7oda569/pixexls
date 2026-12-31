// The cinematic studio, part 4: the prompt, the score, and the move into the editor. Each of the three
// is checked for the thing that would make it dishonest — a prompt with Arabic noise in it, a score
// pretending to have seen an image, a "transfer" that adds nothing to the document.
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
  const dir = await import('./js/engines/cinematic-directions.js');
  const pr = await import('./js/engines/cinematic-prompt.js');
  const refs = await import('./js/engines/design-references.js');
  const d = dir.generateDirections({ formatId: 'film-poster', genreId: 'horror', roles: { lighting: [{ name: 'x' }] }, seed: 4 }).directions[0];
  const prompt = pr.buildPrompt(d, { provider: 'pollinations', formatId: 'film-poster', genreId: 'horror' });
  const noNeg = pr.buildPrompt(d, { provider: 'flux-schnell', formatId: 'film-poster', genreId: 'horror' });
  const score = pr.scoreDirection(d, { genreId: 'horror', weights: refs.tasteWeights() });
  return {
    prompt: prompt.prompt,
    arabicInPrompt: (prompt.prompt.match(/[\u0600-\u06FF]/g) || []).length,
    hasNegatives: prompt.negativesSupported && prompt.negative.length > 0,
    noNegativesForFlux: noNeg.negativesSupported === false && noNeg.negative === '',
    withinLimit: prompt.chars <= prompt.maxChars,
    explains: prompt.why.length,
    saysNoModel: /مفيش موديل|محتاج مفتاح/.test(prompt.note),
    criteria: score.criteria.length,
    everyCriterionHasWhy: score.criteria.every((c) => c.why && c.why.length > 3),
    disclaimer: score.disclaimer,
    notMeasured: score.notMeasured.length,
    overall: score.overall
  };
});
check('the prompt is English, with no Arabic left inside it', engine.arabicInPrompt === 0, engine.prompt.slice(0, 80));
check('the prompt fits the provider’s limit', engine.withinLimit === true, `${engine.prompt.length} chars`);
check('every line of the prompt has a stated reason', engine.explains >= 5, `${engine.explains} reasons`);
check('a provider that takes negatives gets them', engine.hasNegatives === true);
check('a provider that ignores negatives is not sent any', engine.noNegativesForFlux === true);
check('it says plainly that no model is connected', engine.saysNoModel === true);
check('twelve criteria are scored', engine.criteria === 12, String(engine.criteria));
check('every criterion says why it scored that', engine.everyCriterionHasWhy === true);
check('the score carries its own disclaimer', /مش حقيقة موضوعية|مش حكم/.test(engine.disclaimer), engine.disclaimer.slice(0, 60));
check('the criterion it cannot measure is named as unmeasured', engine.notMeasured >= 1, `${engine.notMeasured} unmeasured`);

// The panel: generate, then use the three buttons.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('cinematic'));
await new Promise((r) => setTimeout(r, 900));
const ui = await p.evaluate(async () => {
  const setSel = (id, v) => { const el = document.querySelector(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
  setSel('#cn-format', 'film-poster');
  setSel('#cn-genre', 'horror');
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#cn-gen').click();
  await new Promise((r) => setTimeout(r, 800));
  const before = window.__pixexls.store.doc.layers.length;
  document.querySelector('[data-prompt="0"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const promptOut = document.querySelector('[data-out="0"]').textContent;
  document.querySelector('[data-score="0"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const scoreOut = document.querySelector('[data-out="0"]').textContent;
  document.querySelector('[data-transfer="0"]').click();
  await new Promise((r) => setTimeout(r, 700));
  const s = window.__pixexls.store;
  const after = s.doc.layers.length;
  const last = s.doc.layers[s.doc.layers.length - 1];
  return { before, after, lastType: last && last.type, lastText: last && last.text, promptOut, scoreOut, transferOut: document.querySelector('[data-out="0"]').textContent };
});
check('the panel builds a prompt from the card', /Prompt|البرومبت/.test(ui.promptOut) && /mood|layout|composition/.test(ui.promptOut), ui.promptOut.slice(0, 80));
check('the panel scores the direction out of 100', /\/100/.test(ui.scoreOut), ui.scoreOut.slice(0, 70));
check('sending to the editor really adds a text layer', ui.after === ui.before + 1 && ui.lastType === 'text', `${ui.before} → ${ui.after} · ${ui.lastType}`);
check('the layer carries the direction’s name', !!ui.lastText && ui.lastText.length > 2, ui.lastText);

const undone = await p.evaluate(() => {
  const s = window.__pixexls.store;
  s.undo();
  return s.doc.layers.length;
});
check('one undo takes the transfer back', undone === ui.before, `back to ${undone} layers`);

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
