// req. 144, second half — the dictionary is 100% French, but a lot of the interface was written as
// inline pairs L('عربي', 'English') inside the code. Those fall back to English in French mode, so a
// screen can be 100% translated in the table and English on the glass. This test counts the pairs that
// are still inline (from the source, with fs) and reads the language panel in French mode (with the
// browser). Both numbers are reported, so the remaining work cannot be quietly forgotten.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const ROOT = process.env.REPO || '/workspace/pixexls-new';
const CEILING = Number(process.env.INLINE_CEILING || 1973);
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

// 1) The source measure: how many inline Arabic/English pairs are left in the interface code.
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const files = walk(path.join(ROOT, 'js/ui'));
let inline = 0;
const perFile = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const n = (src.match(/\bL\(\s*'/g) || []).length;
  if (n) { inline += n; perFile.push(`${path.relative(ROOT, f)}: ${n}`); }
}
console.log(`inline pairs in js/ui: ${inline} (ceiling ${CEILING})`);
check('the inline Arabic/English pairs are going down, not up', inline <= CEILING, `${inline} left · ${perFile.length} files`);
const sheetPairs = (fs.readFileSync(path.join(ROOT, 'js/ui/sheets/language-sheet.js'), 'utf8').match(/\bL\(\s*'/g) || []).length;
check('the language panel has no inline pairs left', sheetPairs === 0, `${sheetPairs} in language-sheet.js`);

// 2) The screen measure: in French mode, the language panel is French.
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const panel = await p.evaluate(async () => {
  window.__pixexls.i18n.setLang('fr');
  await new Promise((r) => setTimeout(r, 500));
  window.__pixexls.shell.ui.openSheet('language');
  await new Promise((r) => setTimeout(r, 700));
  const body = document.querySelector('#sheet-body');
  const text = body ? body.textContent : '';
  const title = (document.querySelector('#sheet-title') || {}).textContent || '';
  return {
    title: title.trim(),
    hasLangue: /Langue/.test(text),
    hasChoisir: /Choisir/.test(text),
    // A language's own name stays in its own script — « العربية » on its row is correct, not a miss.
    // Letters only: Arabic-Indic digits in the Arabic row's date are not untranslated text, and a
    // language's own name stays in its own script — « العربية » on its row is correct, not a miss.
    arabic: (text.replace(/العربية/g, '').match(/[\u0621-\u063A\u0641-\u064A]/g) || []).length,
    english: /Interface language|Choose|How a language/.test(text),
    sample: text.replace(/\s+/g, ' ').slice(0, 160)
  };
});
check('the panel title is French', /Langue/.test(panel.title) || panel.hasLangue, `« ${panel.title || panel.sample} »`);
check('the panel speaks French, not English', panel.hasChoisir && !panel.english, panel.sample);
check('no Arabic is left inside the French panel', panel.arabic === 0, `${panel.arabic} Arabic characters`);

// The rest of the shell, counted the same way: visible elements that still carry Arabic while the
// interface is in French. These are the inline pairs and the static labels that have not been moved
// into the dictionary yet — the honest size of what is left on this requirement.
const shellArabic = await p.evaluate(async () => {
  document.querySelector('#sheet-close')?.click();
  await new Promise((r) => setTimeout(r, 400));
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('#view, canvas, #sheet')) continue;
    if (!el.offsetParent) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim();
    if (own && /[\u0600-\u06FF]/.test(own)) bad.push(own.slice(0, 24));
  }
  return { count: bad.length, sample: bad.slice(0, 5) };
});
console.log(`Arabic labels still visible in French mode: ${shellArabic.count} — ${shellArabic.sample.join(' | ')}`);
check('the shell is not silently regressing', shellArabic.count <= Number(process.env.SHELL_CEILING || 40), `${shellArabic.count} labels left`);

// 3) And the panel still works: choosing French from it keeps French.
const after = await p.evaluate(async () => {
  const btn = document.querySelector('[data-lang="fr"]');
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 900));
  return { lang: document.documentElement.lang, dir: document.documentElement.dir };
});
check('the panel still switches language', after.lang === 'fr' && after.dir === 'ltr', `${after.lang}/${after.dir}`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
