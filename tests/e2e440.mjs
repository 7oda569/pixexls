// The analyser now cites the rule behind every finding. This checks the part that could go wrong
// quietly: a finding claiming to be an ERROR while its rule is still under review or unofficial.
// Read from the engine, then from the panel on a phone-width viewport.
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
  const diagMod = await import('./js/engines/design-diagnosis.js');
  const k = await import('./js/engines/design-knowledge.js');
  // A document whose measurements are supplied directly, so the geometry findings can be checked
  // without a rendered canvas: a layer stuck 2px from the edge, a low-contrast palette, a tiny text.
  const doc = {
    width: 1080, height: 1080, layers: [
      { id: 'L1', type: 'shape', x: 2, y: 2, w: 200, h: 200, visible: true },
      { id: 'L2', type: 'text', x: 300, y: 900, w: 300, h: 40, size: 10, color: '#dddddd', text: 'نص', visible: true },
      { id: 'L3', type: 'text', x: 302, y: 500, w: 300, h: 40, size: 20, color: '#222222', text: 'عنوان', visible: true },
      { id: 'L4', type: 'shape', x: 600, y: 600, w: 300, h: 300, visible: true }
    ]
  };
  const analysis = {
    geometry: { contentLayers: 4, margins: { left: 2, top: 2, right: 60, bottom: 60 }, balance: { horizontal: 0.05, vertical: 0.05 } },
    colors: { lowContrast: true, contrast: { min: 1.8 }, background: { rgb: [255, 255, 255], hex: '#FFFFFF' } },
    negative: null
  };
  const diag = diagMod.diagnose({ doc, analysis });
  const fixes = diagMod.suggestFixes({ doc, analysis, diagnosis: diag }).suggestions;
  return {
    version: diag.version,
    issueCount: diag.issues.length,
    ids: diag.issues.map((i) => i.id),
    kinds: diag.issues.map((i) => `${i.id}:${i.verdict.kind}`),
    everyIssueCites: diag.issues.every((i) => Array.isArray(i.rules) && i.rules.length > 0),
    everyIssueHasVerdict: diag.issues.every((i) => i.verdict && ['error', 'violation', 'suggestion'].includes(i.verdict.kind)),
    ruleIdsExist: diag.issues.every((i) => i.rules.every((r) => !!k.ruleById(r))),
    // A finding may only claim a global standard if at least one of its rules is official and none
    // of them is still under review. That is the ladder's own condition, checked against the base.
    noFalseError: diag.issues.every((i) => {
      if (i.verdict.kind !== 'error') return true;
      const rs = i.rules.map((r) => k.ruleById(r)).filter(Boolean);
      return rs.some((r) => r.officialSource === true && r.needsReview === false) && !rs.some((r) => r.needsReview === true);
    }),
    marginVerdict: (diag.issues.find((i) => i.id === 'margin') || {}).verdict || null,
    errorIssues: diag.issues.filter((i) => i.verdict.kind === 'error').map((i) => i.id),
    suggestionIssues: diag.issues.filter((i) => i.verdict.kind === 'suggestion').map((i) => i.id),
    violationIssues: diag.issues.filter((i) => i.verdict.kind === 'violation').map((i) => i.id),
    fixCount: fixes.length,
    fixIds: fixes.map((f) => f.id),
    everyFixCites: fixes.length > 0 && fixes.every((f) => Array.isArray(f.rules) && f.rules.length > 0 && f.verdict),
    fixSpecs: fixes.map((f) => `${f.id}:${f.spec || '-'}`),
    specForGeometry: diagMod.specFor('geometry'),
    reviewOnly: (() => { const r = k.RULES.find((x) => x.needsReview); return r ? k.verdictFor([r.id]).kind : null; })(),
    allOfficial: k.verdictFor(['r132', 'r144']).kind
  };
});

check('every finding cites at least one rule', engine.everyIssueCites, `${engine.issueCount} findings: ${engine.ids.join(', ')}`);
check('every cited rule id exists in the knowledge base', engine.ruleIdsExist);
check('every finding carries a verdict', engine.everyIssueHasVerdict);
check('NO finding claims "error" unless its rules are official and not under review', engine.noFalseError, `errors: ${engine.errorIssues.join(',') || 'none'} · suggestions: ${engine.suggestionIssues.join(',') || 'none'}`);
check('a rule under review alone can never be an error or a violation', engine.reviewOnly === 'suggestion', engine.reviewOnly);
check('suggestions cite rules too', engine.everyFixCites, `${engine.fixCount} suggestions`);
check('the geometry suggestion carries the size from the rule, not an invented number', /r24/.test(engine.specForGeometry), engine.specForGeometry.slice(0, 70));
check('a finding whose rules are all official can still reach "error"', engine.allOfficial === 'error', engine.allOfficial);
check('a finding backed by a global standard is called a standard violation', engine.errorIssues.length > 0, `error: ${engine.errorIssues.join(',')}`);
check('a finding backed only by the user\'s own rule is called exactly that, not a weak suggestion', engine.violationIssues.length > 0, `violation: ${engine.violationIssues.join(',')}`);
check('all three tiers are reachable on real rules', engine.errorIssues.length > 0 && engine.violationIssues.length > 0 && engine.reviewOnly === 'suggestion', engine.kinds.join(', '));

// The panel: open the analysis sheet and look for the citation line.
await p.evaluate(() => window.__pixexls?.shell?.ui?.openSheet?.('analysis'));
await new Promise((r) => setTimeout(r, 1600));
const panel = await p.evaluate(() => {
  const root = document.querySelector('#sheet-body, .sheet-body, #sheet');
  const txt = (root || document.body).innerText || '';
  return {
    open: txt.length > 0,
    cites: /r\d+/.test(txt),
    saysVerdict: /اقتراح|خطأ|Suggestion|Error/.test(txt),
    saysRules: /القواعد|Rules/.test(txt),
    text: txt.slice(0, 300)
  };
});
check('the analysis panel opens', panel.open, panel.text.replace(/\n/g, ' ').slice(0, 90));
check('the panel shows the rule ids behind its findings', panel.cites);
check('the panel labels each finding suggestion or error', panel.saysVerdict && panel.saysRules);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
