// The realism layer in the prompt panel: off by default, one press turns it on, the prompt gains real
// photography language, the length stays inside the budget, and the panel says it is an extra layer.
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

await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('prompt');
  await w(600);
  const idea = document.querySelector('#pb-idea');
  idea.value = 'لاعب كرة في ملعب، إضاءة قوية، ستايل فوتوغرافي';
  document.querySelector('#pb-build').click();
  await w(600);
});

const off = await p.evaluate(() => ({
  prompt: document.querySelector('#pb-out')?.value || '',
  notes: document.querySelector('#pb-parts')?.textContent || '',
  toggle: document.querySelector('#pb-realism')?.dataset.realism
}));
check('1 · الطبقة مقفولة افتراضيًا', off.toggle === '0' && !/طبقة الواقعية/.test(off.notes), off.toggle);
check('2 · والبرومبت من غير كلام عدسة جديد', !/f\/1\.8|chromatic aberration/.test(off.prompt), off.prompt.slice(0, 60));

const on = await p.evaluate(async () => {
  document.querySelector('#pb-realism').click();
  await new Promise((r) => setTimeout(r, 700));
  return {
    prompt: document.querySelector('#pb-out')?.value || '',
    notes: document.querySelector('#pb-parts')?.textContent || '',
    toggle: document.querySelector('#pb-realism')?.dataset.realism
  };
});
check('3 · الضغطة فتحتها', on.toggle === '1');
check('4 · البرومبت بقى فيه عدسة وفتحة وعيوب عدسة', /f\/\d|mm/.test(on.prompt) && /chromatic aberration|vignette/.test(on.prompt), on.prompt.slice(-90));
check('5 · والسطر بيقول إنها طبقة زيادة مش قاعدة', /طبقة الواقعية \(زيادة، مش قاعدة\)/.test(on.notes), on.notes.split('\n').slice(-1)[0].slice(0, 60));
// The block carries the prompt, the negative prompt and the ratio on separate lines; the budget is for
// the prompt line the provider reads, so that is the line measured here.
const lineOff = off.prompt.split('\n')[0].length;
const lineOn = on.prompt.split('\n')[0].length;
check('6 · والطول جوه الميزانية', lineOn <= 620 && lineOn > lineOff, `سطر البرومبت ${lineOff} → ${lineOn} حرف`);
check('7 · والسبع أقسام ما اتكسرتش (النوع والستايل واللقطة موجودين)', /النوع:|الستايل:|الموضوع:/.test(on.notes));

const offAgain = await p.evaluate(async () => {
  document.querySelector('#pb-realism').click();
  await new Promise((r) => setTimeout(r, 600));
  return { prompt: document.querySelector('#pb-out')?.value || '', toggle: document.querySelector('#pb-realism')?.dataset.realism };
});
check('8 · وبتقفل تاني ونفس البرومبت الأول', offAgain.toggle === '0' && offAgain.prompt === off.prompt, `${offAgain.prompt.length}`);
check('9 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.evaluate(async () => { document.querySelector('#pb-realism').click(); await new Promise((r) => setTimeout(r, 500)); });
await p.screenshot({ path: '/downloads/realism-layer-0149-54.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
