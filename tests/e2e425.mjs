// req. 144 — the third language has to be real: offered in the picker, chosen from it, and every
// string on the screen in French with no raw key anywhere. Counted two ways on purpose: the dictionary
// is read directly (a document measure), and the screen is read after switching (the thing a person
// actually sees). A language that is 100% in a table and half-English on screen is not done.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1100, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

// 1) The dictionary itself: every Arabic key has a French string, and nothing is left blank.
const table = await p.evaluate(() => {
  const { i18n } = window.__pixexls;
  const cov = i18n.coverage({ includeUnavailable: true });
  return { cov, locales: i18n.LOCALES.map((l) => ({ id: l.id, name: l.name, dir: l.dir, available: l.available !== false })) };
});
const frCov = table.cov.find((c) => c.id === 'fr');
check('French is complete in the dictionary', !!frCov && frCov.done === frCov.total && frCov.percent === 100, frCov ? `${frCov.done}/${frCov.total} = ${frCov.percent}%` : 'no fr');
check('French is offered, not hidden', table.locales.some((l) => l.id === 'fr' && l.available === true), JSON.stringify(table.locales.map((l) => `${l.id}:${l.available}`)));
check('French reads left to right', table.locales.find((l) => l.id === 'fr')?.dir === 'ltr');

// 2) Choosing it from the interface, the way a person does: the menu, then the language panel, then
// the row for French. A language reachable only from a console is not offered.
const fromPanel = await p.evaluate(async () => {
  const menuBtn = document.querySelector('#btn-menu');
  if (!menuBtn) return { step: 'no menu button' };
  menuBtn.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, .menu-item, [role="menuitem"]')]
    .find((el) => /لغة الواجهة|Interface language/.test(el.textContent || ''));
  if (!item) return { step: 'no language item in the menu' };
  item.click();
  await new Promise((r) => setTimeout(r, 600));
  const choose = document.querySelector('[data-lang="fr"]');
  if (!choose) return { step: 'no French row in the panel' };
  choose.click();
  await new Promise((r) => setTimeout(r, 900));
  return { step: 'ok', lang: document.documentElement.lang, dir: document.documentElement.dir };
});
check('French is chosen from the language panel, not from a console', fromPanel.step === 'ok' && fromPanel.lang === 'fr', JSON.stringify(fromPanel));
await p.evaluate(() => window.__pixexls.i18n.setLang('ar'));
await new Promise((r) => setTimeout(r, 500));

// 3) Switching from the API, which is what the panel and the menu use.
const before = await p.evaluate(() => ({
  lang: document.documentElement.lang,
  dir: document.documentElement.dir,
  sample: document.querySelector('[data-tool]')?.textContent.trim() || ''
}));
const switched = await p.evaluate(() => {
  window.__pixexls.i18n.setLang('fr');
  return { lang: document.documentElement.lang, dir: document.documentElement.dir };
});
await new Promise((r) => setTimeout(r, 900));
const after = await p.evaluate(() => {
  const texts = [...document.querySelectorAll('[data-tool], #btn-menu, #btn-export, .tool-rail button')]
    .map((el) => el.textContent.trim()).filter(Boolean);
  return { lang: document.documentElement.lang, dir: document.documentElement.dir, texts: texts.slice(0, 12), sample: document.querySelector('[data-tool]')?.textContent.trim() || '' };
});
check('the page switches to French', switched.lang === 'fr' && after.lang === 'fr', `${before.lang} → ${after.lang}`);
check('the direction goes back to left-to-right', after.dir === 'ltr', `${before.dir} → ${after.dir}`);
check('the interface really changes language', after.sample !== before.sample && after.sample.length > 0, `« ${before.sample} » → « ${after.sample} »`);

// 4) No raw key anywhere on the screen. A key shown instead of a sentence is the failure this whole
// requirement exists to prevent, so it is counted across every visible text node.
const raw = await p.evaluate(() => {
  const { i18n } = window.__pixexls;
  const keys = new Set();
  for (const id of ['ar', 'en', 'fr']) for (const k of Object.keys((window.__pixexls.i18n.dict || {})[id] || {})) keys.add(k);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found = [];
  while (walker.nextNode()) {
    const t = walker.currentNode.nodeValue.trim();
    if (!t || t.length > 40) continue;
    if (keys.has(t)) found.push(t);
  }
  return found;
});
check('not one raw key is shown on the screen', raw.length === 0, raw.slice(0, 4).join(', '));

// 5) Numbers and dates follow the language, not the browser.
const nums = await p.evaluate(() => ({ fr: window.__pixexls.i18n.n(1234.5), en: (() => { window.__pixexls.i18n.setLang('en'); const v = window.__pixexls.i18n.n(1234.5); window.__pixexls.i18n.setLang('fr'); return v; })() }));
check('numbers are written the French way', nums.fr !== nums.en && /1\s?234,5/.test(nums.fr), `fr « ${nums.fr} » · en « ${nums.en} »`);

// 6) And back again: Arabic is not lost by adding a third language.
const back = await p.evaluate(() => {
  window.__pixexls.i18n.setLang('ar');
  return { lang: document.documentElement.lang, dir: document.documentElement.dir };
});
await new Promise((r) => setTimeout(r, 600));
const backText = await p.evaluate(() => document.querySelector('[data-tool]')?.textContent.trim() || '');
check('switching back to Arabic works', back.lang === 'ar' && back.dir === 'rtl', `${back.lang}/${back.dir}`);
check('the Arabic labels come back', backText === before.sample, `« ${backText} »`);

// 7) The choice survives a reload — a language that resets on refresh is a language nobody keeps.
await p.evaluate(() => window.__pixexls.i18n.setLang('fr'));
await new Promise((r) => setTimeout(r, 600));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));
const persisted = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
check('the language survives a reload', persisted.lang === 'fr' && persisted.dir === 'ltr', `${persisted.lang}/${persisted.dir}`);

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
