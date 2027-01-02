// Context-aware help (246): the suggestions at the top of the docs panel must follow the document, and a
// press must land on the topic it names.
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
const read = async () => p.evaluate(() => ({
  chips: [...document.querySelectorAll('#guide-now [data-goto]')].map((c) => c.dataset.goto),
  labels: [...document.querySelectorAll('#guide-now [data-goto]')].map((c) => (c.textContent || '').trim()),
  hidden: document.querySelector('#guide-now-wrap')?.hidden
}));
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.commit('فاضي', { coalesce: false }); await w(300);
  await window.__pixexls.ui.openSheet('guide'); await w(900);
});
const empty = await read();
const afterAdd = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  document.querySelector('#sheet-close')?.click(); await w(400);
  for (let i = 0; i < 3; i += 1) {
    s.doc.layers.push({ id: `g-${i}`, name: `نص ${i}`, type: 'text', text: 'عربي', x: 10, y: 10 + i * 30, w: 200, h: 24, fill: '#fff', visible: true, opacity: 1, blend: 'normal' });
  }
  s.commit('نصوص', { coalesce: false }); await w(300);
  await window.__pixexls.ui.openSheet('guide'); await w(900);
  return { chips: [...document.querySelectorAll('#guide-now [data-goto]')].map((c) => c.dataset.goto) };
});
const jumped = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const chip = document.querySelector('#guide-now [data-goto="text"]');
  chip?.click(); await w(900);
  const el = document.querySelector('[data-topic="text"]');
  const r = el ? el.getBoundingClientRect() : null;
  return { clicked: !!chip, visible: !!r && r.top > -50 && r.top < window.innerHeight, highlighted: el ? el.classList.contains('is-new') : false };
});
check('١ · تصميم فاضي بيقترح البداية الصح', empty.chips.includes('import'), empty.labels.join(' · ').slice(0, 90));
check('٢ · الاقتراحات من التصميم مش قائمة ثابتة', JSON.stringify(empty.chips) !== JSON.stringify(afterAdd.chips), `فاضي: ${empty.chips.join('+')} · بعد النصوص: ${afterAdd.chips.join('+')}`);
check('٣ · تصميم فيه نصوص بيقترح النص', afterAdd.chips.includes('text'), afterAdd.chips.join(' · '));
check('٤ · الضغط بيودّي للموضوع فعلًا', jumped.clicked && jumped.visible, `ظاهر: ${jumped.visible} · متظلّل: ${jumped.highlighted}`);
check('٥ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#guide-now-wrap')?.scrollIntoView({ block: 'start' }));
await new Promise((r) => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/context-help-0149-88.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
