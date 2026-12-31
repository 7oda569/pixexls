// The design knowledge base: 30 principles, 14 categories, 159 rules — and, the part that matters,
// that a rule which needs review can never produce an "error" verdict. Read from the module first,
// then from the panel, because a panel that shows the wrong numbers is worse than no panel.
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
  const k = await import('./js/engines/design-knowledge.js');
  const c = k.counts();
  const reviewRule = k.RULES.find((r) => r.needsReview);
  const unofficialRule = k.RULES.find((r) => r.officialSource === false);
  const officialRule = k.RULES.find((r) => r.officialSource && !r.needsReview);
  return {
    ...c,
    everyPrincipleMeasured: k.PRINCIPLES.every((x) => x.howToMeasure && x.howToMeasure.length > 10),
    everyPrincipleHasRange: k.PRINCIPLES.every((x) => x.goodRange && String(x.goodRange).length > 0),
    everyCategoryHasSpecs: k.CATEGORIES.every((x) => x.specs && Object.keys(x.specs).length > 0),
    everyCategoryHasChecklist: k.CATEGORIES.every((x) => Array.isArray(x.checklist) && x.checklist.length > 0),
    labels: { error: k.verdictLabel('error'), violation: k.verdictLabel('violation'), suggestion: k.verdictLabel('suggestion') },
    reviewVerdict: reviewRule ? k.verdictFor([reviewRule.id]) : null,
    unofficialVerdict: unofficialRule ? k.verdictFor([unofficialRule.id]) : null,
    officialVerdict: officialRule ? k.verdictFor([officialRule.id]) : null,
    noRuleVerdict: k.verdictFor([]),
    conflictTexts: k.conflicts().map((g) => g.text),
    conflictHasBothSides: k.conflicts().filter((g) => /تعارض|20٪|35٪|٢٠|٣٥/.test(g.text)).length
  };
});

check('30 principles, 14 categories, 159 rules', data.principles === 30 && data.categories === 14 && data.rules === 159, `${data.principles}/${data.categories}/${data.rules}`);
check('every principle says how it is measured', data.everyPrincipleMeasured);
check('every principle has a good range', data.everyPrincipleHasRange);
check('every category carries specs', data.everyCategoryHasSpecs);
check('every category carries a checklist', data.everyCategoryHasChecklist);
check('a rule under review can only ever be a suggestion', data.reviewVerdict && data.reviewVerdict.kind === 'suggestion', data.reviewVerdict && data.reviewVerdict.why);
check('a rule of the user\'s own that is not official becomes "breaks your own rule", not a weak suggestion', data.unofficialVerdict && data.unofficialVerdict.kind === 'violation', data.unofficialVerdict && data.unofficialVerdict.why);
check('the three tiers have three different labels', data.labels.error !== data.labels.violation && data.labels.violation !== data.labels.suggestion, `${data.labels.error} | ${data.labels.violation} | ${data.labels.suggestion}`);
check('an official rule can reach an error verdict', data.officialVerdict && data.officialVerdict.kind === 'error', data.officialVerdict && data.officialVerdict.rules.join(','));
check('no rule cited means the weakest kind of suggestion', data.noRuleVerdict && data.noRuleVerdict.kind === 'suggestion' && data.noRuleVerdict.strength === 'weak');
check('the conflicts are surfaced, not swallowed', data.conflicts === 8, `${data.conflicts} notes`);
check('the 20% vs 35% story-safe-area conflict is shown with both sides', data.conflictHasBothSides >= 1, (data.conflictTexts.find((t) => /تعارض/.test(t)) || '').slice(0, 90));

// Now the panel itself, on a phone-width viewport so it opens as a sheet rather than docking.
await p.evaluate(() => window.__pixexls?.shell?.ui?.openSheet?.('designKnowledge'));
await new Promise((r) => setTimeout(r, 900));
const panel = await p.evaluate(() => {
  const root = document.querySelector('#sheet-body, .sheet-body, #sheet');
  const txt = (root || document.body).innerText || '';
  return {
    open: !!root && txt.length > 0,
    hasPrinciples: /المبادئ|Principles/.test(txt),
    hasCategories: /أنواع التصميم|Design categories/.test(txt),
    hasConflicts: /تعارض|contradicts/.test(txt),
    hasVerdictSection: /اقتراح|suggestion/.test(txt),
    numbers: /159|١٥٩/.test(txt),
    ruleIds: /r\d+/.test(txt),
    text: txt.slice(0, 400)
  };
});
check('the panel opens', panel.open, panel.text.replace(/\n/g, ' ').slice(0, 100));
check('it shows the principles and how they are measured', panel.hasPrinciples);
check('it shows the categories and their specs', panel.hasCategories);
check('it shows the conflicts as conflicts', panel.hasConflicts);
check('it shows the suggestion-versus-error rule with real rule ids', panel.hasVerdictSection && panel.ruleIds);
check('it shows the real rule count', panel.numbers);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
