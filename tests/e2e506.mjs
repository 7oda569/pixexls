// Knowledge index (req. 247), the kinds that showed zero: save a knowledge version from its panel, build a
// prompt and generate from the prompt panel, then read the index. The counts must be real, not placeholders.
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

const step1 = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('knowledge'); await w(900);
  const note = document.querySelector('#kv-note');
  const save = document.querySelector('#kv-save');
  if (note) note.value = 'نسخة تجربة الفهرس';
  save?.click(); await w(1200);
  return { hasNote: !!note, hasSave: !!save, state: (document.querySelector('#kv-state')?.textContent || '').trim().slice(0, 80) };
});
const step2 = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('prompt'); await w(900);
  document.querySelector('#pb-idea').value = 'coffee product poster, dark background, one cup, steam';
  document.querySelector('#pb-build')?.click(); await w(900);
  document.querySelector('#pb-generate')?.click();
  for (let i = 0; i < 8; i += 1) { await w(2000); if (document.querySelector('#pb-preview img')) break; }
  const outTxt = (document.querySelector('#pb-out')?.textContent || document.querySelector('#pb-prompt')?.value || '').trim();
  return { built: outTxt.length > 40, img: !!document.querySelector('#pb-preview img, #pb-out img'), hist: (document.querySelector('#pb-history')?.textContent || '').trim().slice(0, 60) };
});
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('knowledgeIndex'); await w(1000);
  document.querySelector('#ki-build')?.click(); await w(1000);
  const state = (document.querySelector('#ki-state')?.textContent || '').trim();
  const q = document.querySelector('#ki-q');
  q.value = 'الفهرس'; q.dispatchEvent(new Event('input', { bubbles: true })); await w(600);
  const rows = [...document.querySelectorAll('[data-ki-hit]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 70));
  return { state, rows };
});
const num = (label) => { const m = out.state.match(new RegExp(`${label}: (\\d+)`)); return m ? Number(m[1]) : -1; };
check('١ · لوحة المعرفة فيها زرار حفظ ونوتة', step1.hasNote && step1.hasSave, step1.state || '—');
check('٢ · نسخة معرفة اتسجلت وظهرت في الفهرس', num('نسخة معرفة') >= 1, out.state.slice(0, 120));
check('٣ · البيلدر بنى برومبت وولّد', step2.built && step2.img, `built=${step2.built} img=${step2.img}`);
check('٤ · نسخ البرومبت بتتجمّع في الفهرس', num('نسخة برومبت') >= 1, `العدد: ${num('نسخة برومبت')}`);
check('٥ · البحث بيلاقي نسخة المعرفة بالكلمة', out.rows.some((r) => /نسخة تجربة الفهرس/.test(r)), out.rows[0] || 'مفيش نتائج');
check('٦ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ki-hits')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/knowledge-kinds-0149-85.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
