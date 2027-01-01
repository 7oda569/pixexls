// The precise-prompt screen: four steps visible at once, the prompt is shown with its notes, a picture is
// measured against the values the prompt asked for, the suggestion appears as text, and the caveat about
// the provider is on the screen.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const PICTURE = process.env.PICTURE || '/downloads/stadium.jpg';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 1200 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('precisePrompt'); await w(700);
});

const opened = await p.evaluate(() => ({
  steps: ['١ · ابنِ', '٢ · ولّد', '٣ · قِس', '٤ · صحّح'].map((t) => document.body.innerText.includes(t)),
  caveat: /٧٩٪|مش ثابت/.test(document.body.innerText),
  regenHidden: document.querySelector('#pp2-regen')?.hidden
}));
check('1 · الأربع خطوات ظاهرة مع بعض', opened.steps.every(Boolean), JSON.stringify(opened.steps));
check('2 · وتحذير المزوّد مكتوب في الشاشة', opened.caveat === true);
check('3 · وزرار «عيد التوليد» مخفي قبل القياس', opened.regenHidden === true);

await p.evaluate(async () => {
  document.querySelector('#pp2-idea').value = 'لاعب كرة في ملعب، إضاءة قوية';
  document.querySelector('#pp2-realism').click();
  document.querySelector('#pp2-build').click();
  await new Promise((r) => setTimeout(r, 600));
});
const built = await p.evaluate(() => document.querySelector('#pp2-built')?.textContent || '');
check('4 · البرومبت بيتبني وفيه طبقة الواقعية', /طبقة الواقعية/.test(built) && /f\/\d|mm/.test(built), built.slice(-90));

const input = await p.$('#pp2-file');
await input.uploadFile(PICTURE);
await new Promise((r) => setTimeout(r, 2500));
const measured = await p.evaluate(() => ({
  rows: [...document.querySelectorAll('#pp2-rows .row')].map((r) => r.innerText.replace(/\n/g, ' ')),
  verdict: document.querySelector('#pp2-verdict')?.textContent || '',
  fix: document.querySelector('#pp2-fix')?.textContent || '',
  regenHidden: document.querySelector('#pp2-regen')?.hidden
}));
check('5 · القياس اشتغل على صورة حقيقية', measured.rows.length >= 5, `${measured.rows.length} صف`);
check('6 · والحكم واحد', /قريب|بعيد/.test(measured.verdict), measured.verdict.slice(0, 60));
check('7 · والاقتراح نص في الخطوة الرابعة', /اقتراح|مفيش اقتراح/.test(measured.fix), measured.fix.slice(0, 70));
check('8 · والبرومبت ما اتغيّرش بعد القياس', (await p.evaluate(() => document.querySelector('#pp2-built')?.textContent || '')) === built);
check('9 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/precise-prompt-0149-55.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
