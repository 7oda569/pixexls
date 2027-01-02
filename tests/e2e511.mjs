// Docs hub (items 254/255/256/258): the four new documents must be listed and must open with real content.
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
const list = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('docsHub'); await w(1200);
  const txt = (document.querySelector('.sheet')?.textContent || '').replace(/\s+/g, ' ');
  const ids = [...document.querySelectorAll('.sheet [data-doc]')].map((e) => e.dataset.doc);
  return { txt: txt.slice(0, 400), ids };
});
const open = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const btn = document.querySelector('.sheet [data-doc="threat"]') || [...document.querySelectorAll('.sheet button')].find((b2) => /نموذج التهديد/.test(b2.textContent || ''));
  btn?.click(); await w(2000);
  const body = (document.querySelector('.sheet')?.textContent || '').replace(/\s+/g, ' ');
  return { clicked: !!btn, hasThreat: /التهديد|نموذج التهديد/.test(body), hasMitigation: /الحماية|محمي/.test(body), len: body.length };
});
const open2 = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const btn = document.querySelector('.sheet [data-doc="cost"]') || [...document.querySelectorAll('.sheet button')].find((b2) => /نموذج التكلفة/.test(b2.textContent || ''));
  btn?.click(); await w(2000);
  const body = (document.querySelector('.sheet')?.textContent || '').replace(/\s+/g, ' ');
  return { clicked: !!btn, hasZero: /صفر تكلفة|٠/.test(body), len: body.length };
});
check('١ · الأربع ملفات في قائمة مركز التوثيق', ['threat', 'cost', 'capacity', 'release'].every((id) => list.ids.includes(id)), list.ids.join(' · ').slice(0, 100));
check('٢ · نموذج التهديد بيفتح ومحتواه حقيقي', open.clicked && open.hasThreat && open.hasMitigation, `${open.len} حرف`);
check('٣ · نموذج التكلفة بيفتح وفيه أرقامه', open2.clicked && open2.hasZero, `${open2.len} حرف`);
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('.sheet-body')?.scrollTo(0, 0));
await new Promise((r) => setTimeout(r, 400));
await p.screenshot({ path: '/downloads/docs-hub-0149-89.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
