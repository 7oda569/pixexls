// A panel opened on a first visit must be visible: the welcome takeover comes down the moment a sheet
// opens, and it does not come back. Driven from ☰ like a person would, on a fresh profile.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

// 1 · the takeover is there on a fresh profile
const before = await p.evaluate(() => ({ card: !!document.querySelector('#first-run'), skip: !!document.querySelector('#fr-skip') }));
check('1 · شاشة الترحيب ظاهرة أول زيارة', before.card && before.skip);

// 2 · open a panel from ☰ and the card goes
const after = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#btn-menu')?.click(); await w(800);
  document.querySelector('[data-open-sheet="promptBuilder"]')?.click(); await w(1200);
  const sheet = document.querySelector('#pb-idea');
  const card = document.querySelector('#first-run');
  // is the panel actually on top where a person can reach it?
  // Is the panel the thing at the middle of the screen, or is something lying on top of it?
  const panel = document.querySelector('.sheet') || document.querySelector('.sheet-body');
  const box = panel ? panel.getBoundingClientRect() : null;
  const top = box ? document.elementFromPoint(Math.round(box.left + box.width / 2), Math.round(box.top + Math.min(box.height / 2, 200))) : null;
  return { card: !!card, sheet: !!sheet, reachable: !!(top && (panel === top || panel.contains(top))) };
});
check('2 · الشيت فتح وشاشة الترحيب اتقفلت', after.card === false && after.sheet === true, JSON.stringify(after));
check('3 · والشيت هو اللي في المقدمة فعلًا (مش تحته)', after.reachable === true);

// 4 · it does not come back on the next visit
const again = await p.evaluate(() => localStorage.getItem('pixexls.onboarded'));
check('4 · ومش هيرجع تاني (اتسجل إنه اتشاف)', !!again, String(again));

// 5 · the character counter still reports the number the builder enforces
const counter = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const ta = document.querySelector('#pb-idea');
  ta.value = 'بوستر مباراة كورة في استاد بالليل';
  document.querySelector('#pb-preset-sports-matchday')?.click(); await w(400);
  document.querySelector('#pb-build')?.click(); await w(600);
  return document.querySelector('#pb-count')?.textContent || '';
});
check('5 · عدّاد الحروف لسه بيقول ٩٠٠ مش ٢٠٤٨', /\/ 900/.test(counter), counter);
check('6 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/first-run-fixed.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
