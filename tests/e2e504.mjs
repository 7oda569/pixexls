// The tournament (recipe item 7): four attempts, measured on their pixels, and the strongest of each kept.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2200));
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('artDirector'); await w(800);
  document.querySelector('#ad-subject').value = 'footballer in a red kit, stadium floodlights behind';
  document.querySelector('#ad-mood').value = 'sports';
  document.querySelector('#ad-build').click(); await w(600);
  document.querySelector('#ad-rounds').click();
});
let out = null;
for (let i = 0; i < 30; i += 1) {
  await new Promise((r) => setTimeout(r, 2500));
  out = await p.evaluate(() => ({
    cards: [...document.querySelectorAll('#ad-rounds-out > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim().slice(0, 120)),
    note: (document.querySelector('#ad-rounds-note')?.textContent || '').trim(),
    mergeOn: !document.querySelector('#ad-merge')?.disabled
  }));
  if (out.cards.length >= 4 || /فشل/.test(out.note)) break;
}
const before = await p.evaluate(() => ({ frame: document.querySelector('#ad-frame').value, light: document.querySelector('#ad-light').value, angle: document.querySelector('#ad-angle').value, mood: document.querySelector('#ad-mood').value }));
await p.evaluate(() => document.querySelector('#ad-merge')?.click());
await new Promise((r) => setTimeout(r, 1200));
const after = await p.evaluate(() => ({
  frame: document.querySelector('#ad-frame').value,
  light: document.querySelector('#ad-light').value,
  angle: document.querySelector('#ad-angle').value,
  mood: document.querySelector('#ad-mood').value,
  note: (document.querySelector('#ad-rounds-note')?.textContent || '').trim(),
  prompt: (document.querySelector('#ad-prompt')?.value || '').slice(0, 90)
}));
const scored = out.cards.filter((c) => /الإجمالي: \d/.test(c));
check('١ · أربع محاولات اتولدت واتعرضت', out.cards.length >= 4, `${out.cards.length} محاولة`);
check('٢ · كل محاولة ليها أرقام مقاسة', scored.length >= 3, scored[0] || out.note.slice(0, 80));
check('٣ · اللوحة قالت مين كسب إيه', /محاولة \d/.test(out.note), out.note.slice(0, 110));
check('٤ · زرار الدمج اتفعّل بعد المقارنة', out.mergeOn === true);
const moved = ['frame', 'light', 'angle', 'mood'].filter((k) => before[k] !== after[k]);
check('٥ · الدمج بيقول نتيجته بالظبط: تغيير مسمّى أو إن اختيارك كسب', moved.length > 0 || /كسبت في كل حقل/.test(after.note), `${moved.join('+') || 'مفيش تغيير'} · ${after.note.slice(0, 70)}`);
check('٦ · والبرومبت اتبنى تاني بعد الدمج', after.prompt.length > 40, after.prompt.slice(0, 60));
check('٧ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ad-rounds-out')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 600));
await p.screenshot({ path: '/downloads/tournament-0149-83.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
