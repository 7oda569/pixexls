// Superseding an architecture decision (req. 266 follow-up): the records must support "this replaced
// that" and refuse a broken link, so saying "the decision can change" is backed by something the panel
// and the validator actually do.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => document.getElementById('first-run')?.remove());

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/adr.js', document.baseURI).href);
  const real = m.validate();
  const broken = m.validate([
    { id: 'A-1', status: 'superseded' },
    { id: 'A-1', status: 'accepted' },
    { id: 'A-2', status: 'accepted', supersedes: 'A-9' },
    { id: 'A-3', status: 'accepted', supersedes: 'A-3' }
  ]);
  const replaced = m.validate([
    { id: 'A-1', status: 'superseded' },
    { id: 'A-2', status: 'accepted', supersedes: 'A-1' }
  ]);
  return {
    realOk: real.ok, realProblems: real.problems,
    brokenOk: broken.ok, brokenProblems: broken.problems,
    replacedOk: replaced.ok,
    activeCount: m.active().length,
    total: m.ADRS.length
  };
});
check('القرارات الحالية سليمة (مفيش معرّف مكرر ولا رابط مكسور)', engine.realOk === true, engine.realProblems.join(' · ').slice(0, 80));
check('الفحص بيرفض معرّف مكرر ورابط لقرار مش موجود واستبدال النفس', engine.brokenOk === false && engine.brokenProblems.length >= 3, engine.brokenProblems.join(' · ').slice(0, 120));
check('و«مستبدل» من غير قرار بيستبدله بيترفض', engine.brokenProblems.some((p) => /superseded but nothing supersedes/.test(p)));
check('استبدال صح بيعدّي', engine.replacedOk === true);
check('القرارات السارية = الإجمالي دلوقتي (مفيش استبدال)', engine.activeCount === engine.total, `${engine.activeCount}/${engine.total}`);

// The procedure end to end, on the engine the panel reads: a superseding pair validates, the old record
// leaves `active()`, and the panel offers the "superseded" filter that shows it. (The row's "supersedes"
// line has no DOM test yet — nothing in the log is superseded, and inventing one would be a fake.)
const procedure = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/adr.js', document.baseURI).href);
  const pair = [
    { id: 'ADR-100', status: 'superseded', title: 'old' },
    { id: 'ADR-101', status: 'accepted', supersedes: 'ADR-100', title: 'new' }
  ];
  window.__pixexls.shell.ui.openSheet('adr');
  await new Promise((r) => setTimeout(r, 900));
  return {
    ok: m.validate(pair).ok,
    activeIds: m.active(pair).map((a) => a.id),
    filter: [...document.querySelectorAll('[data-adr-status]')].map((b) => b.dataset.adrStatus)
  };
});
check('قرار جديد يستبدل قديم: الفحص بيعده والقرار القديم بيخرج من السارية', procedure.ok === true && !procedure.activeIds.includes('ADR-100') && procedure.activeIds.includes('ADR-101'), procedure.activeIds.join(' · '));
check('وفي اللوحة فلتر «مستبدل»', procedure.filter.includes('superseded'), procedure.filter.join(' · '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
