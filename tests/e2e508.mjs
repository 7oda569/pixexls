// References (req. 247's reference kind, from the interface): add a picture through the panel's own file
// input and follow it all the way to the knowledge index.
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
const step = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('referenceSets'); await w(900);
  document.querySelector('#rc-name').value = 'مراجع الاختبار';
  document.querySelector('#rc-create')?.click(); await w(800);
  const input = document.querySelector('#rc-list input[type=file]');
  if (!input) return { created: false };
  // A real picture: a warm subject on a dark ground, drawn here and handed to the panel's own input.
  const c = document.createElement('canvas'); c.width = 240; c.height = 300;
  const x = c.getContext('2d');
  x.fillStyle = '#1B1F26'; x.fillRect(0, 0, 240, 300);
  x.fillStyle = '#C08A63'; x.beginPath(); x.ellipse(120, 140, 70, 90, 0, 0, Math.PI * 2); x.fill();
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'مرجع-اختبار.png', { type: 'image/png' });
  const dt = new DataTransfer(); dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await w(2000);
  const listTxt = (document.querySelector('#rc-list')?.textContent || '').replace(/\s+/g, ' ').trim();
  return { created: true, listTxt: listTxt.slice(0, 140), state: (document.querySelector('#rc-state')?.textContent || '').trim().slice(0, 90) };
});
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('knowledgeIndex'); await w(1000);
  document.querySelector('#ki-build')?.click(); await w(1000);
  const state = (document.querySelector('#ki-state')?.textContent || '').trim();
  const q = document.querySelector('#ki-q');
  q.value = 'مرجع-اختبار'; q.dispatchEvent(new Event('input', { bubbles: true })); await w(600);
  const rows = [...document.querySelectorAll('[data-ki-hit]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 70));
  return { state, rows };
});
const refs = (() => { const m = out.state.match(/مرجع: (\d+)/); return m ? Number(m[1]) : -1; })();
check('١ · المجموعة اتعملت من الواجهة', step.created === true);
check('٢ · المرجع اتضاف بالصورة من الواجهة', /1 مرجع/.test(step.listTxt) && !/مفيش مراجع/.test(step.listTxt), step.listTxt.slice(0, 80));
check('٣ · الفهرس شاف المرجع', refs >= 1, `العدد ${refs}`);
check('٤ · البحث بالاسم لقاه', out.rows.some((r) => /مرجع-اختبار/.test(r)), out.rows[0] || 'مفيش نتائج');
check('٥ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ki-hits')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/reference-0149-86.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
