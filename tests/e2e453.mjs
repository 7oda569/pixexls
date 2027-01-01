// The prompt builder, clicked from the interface on the published site — never by calling the engine
// directly. It checks the promise the panel makes: a prompt in English with its sources named, warnings
// you can see, an edit of yours the engine will not overwrite, and «ولّد» putting a real picture in.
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

// 1 · it opens from the interface: menu → the row, not openSheet('…') from the console.
const opened = await p.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The welcome sheet covers the canvas on a first visit; it goes away the way a person dismisses it.
  const skip = [...document.querySelectorAll('button')].find((x) => /مش هبص|تخطي|Skip|ابدأ/.test(x.textContent || ''));
  if (skip) { skip.click(); await wait(600); }
  // The menu lives behind ☰ on a phone.
  document.querySelector('#btn-menu')?.click();
  await wait(800);
  const row = document.querySelector('[data-open-sheet="promptBuilder"]');
  if (row) { row.click(); await wait(1200); }
  return { rowFound: !!row, sheet: !!document.querySelector('#pb-idea') };
});
check('1 · الشيت بيفتح من القائمة', opened.rowFound && opened.sheet, JSON.stringify(opened));

// 2 · an Arabic idea becomes an English prompt with the sections named and their sources
const built = await p.evaluate(async () => {
  const ta = document.querySelector('#pb-idea');
  ta.value = 'بوستر مباراة كورة في استاد بالليل، مساحة فاضية فوق للعنوان';
  document.querySelector('#pb-preset-sports-matchday').click();
  await new Promise((r) => setTimeout(r, 400));
  const sp = document.querySelector('#pb-space');
  sp.value = 'top';
  sp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#pb-build').click();
  await new Promise((r) => setTimeout(r, 500));
  return {
    prompt: document.querySelector('#pb-prompt').value,
    sections: document.querySelector('#pb-sections').textContent,
    warnings: document.querySelector('#pb-warnings').hidden ? '' : document.querySelector('#pb-warnings').textContent,
    count: document.querySelector('#pb-count').textContent,
    presetOn: document.querySelector('#pb-preset-sports-matchday').classList.contains('on')
  };
});
check('2 · برومبت إنجليزي من فكرة عربية', built.prompt.length > 80 && !/[\u0600-\u06FF]/.test(built.prompt), built.prompt.slice(0, 70));
check('3 · كل قسم مكتوب جنبه جه منين', /from your idea|من فكرتك/.test(built.sections) && /from the brief|من البريف/.test(built.sections), built.sections.slice(0, 90));
check('4 · المساحة الفاضية فوق دخلت التكوين', /empty space in the upper third/.test(built.prompt));
check('5 · التحذيرات في بار في الواجهة مش الكونسول', /1024/.test(built.warnings), built.warnings.slice(0, 80));
check('6 · عدّاد الحروف شغال', /\d+ \/ \d+/.test(built.count), built.count);

// 6b · precision mode puts a number with its unit beside each section
const prec = await p.evaluate(async () => {
  const box = document.querySelector('#pb-sections');
  const chips = [...box.querySelectorAll('.chip')].map((c) => c.textContent.trim());
  const note = document.querySelector('#pb-precision-note')?.textContent || '';
  const on = document.querySelector('#pb-precision').classList.contains('on');
  return { chips, note, on };
});
check('6b · أرقام بالوحدة جنب كل قسم', prec.chips.some((c) => /K$/.test(c)) && prec.chips.some((c) => /°$/.test(c)) && prec.chips.some((c) => /mm$/.test(c)) && prec.chips.some((c) => /%$/.test(c)), prec.chips.join(' · '));
check('6c · والشيت بيقول كام قيمة مقاسة', /\d+/.test(prec.note) && prec.on === true, prec.note);

// 6d · switching precision off takes the numbers out of the prompt
const off = await p.evaluate(async () => {
  document.querySelector('#pb-precision').click();
  await new Promise((r) => setTimeout(r, 500));
  const prompt = document.querySelector('#pb-prompt').value;
  const chips = document.querySelectorAll('#pb-sections .chip').length;
  document.querySelector('#pb-precision').click();
  await new Promise((r) => setTimeout(r, 500));
  return { prompt, chips };
});
check('6d · الوضع العادي بيشيل الأرقام', !/\d+K/.test(off.prompt) && off.chips === 0, off.prompt.slice(0, 50));

// 7 · an edit of yours survives a control change, and the panel says it will not be overwritten
const edited = await p.evaluate(async () => {
  const box = document.querySelector('#pb-prompt');
  box.value = box.value + ' my own words at the end';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  const sel = document.querySelector('#pb-aspect');
  sel.value = '16:9';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return { value: box.value, warn: document.querySelector('#pb-warnings').textContent };
});
check('7 · تعديلك مش بيتمسح', /my own words at the end/.test(edited.value), edited.value.slice(-40));
check('8 · والشيت بيقول إن التغيير مش هيتطبق', /معدّل|edited/.test(edited.warn), edited.warn.slice(0, 60));

// 9 · «ولّد» asks the provider and the picture lands in the design as a layer
const gen = await p.evaluate(async () => {
  const before = (window.__pixexls?.store?.doc?.layers || []).length;
  document.querySelector('#pb-generate').click();
  const t0 = Date.now();
  let after = before; let note = '';
  while (Date.now() - t0 < 60000) {
    await new Promise((r) => setTimeout(r, 700));
    after = (window.__pixexls?.store?.doc?.layers || []).length;
    note = document.querySelector('#pb-note')?.textContent || '';
    if (after > before || /فشل|failed|مقفول|off/.test(note)) break;
  }
  return { before, after, note, img: !!document.querySelector('#pb-preview img') };
});
check('9 · الصورة اتولدت واتضافت كطبقة', gen.after > gen.before, `${gen.before} → ${gen.after} · ${gen.note.slice(0, 70)}`);
check('10 · وصورة المعاينة ظاهرة', gen.img === true);
check('11 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/prompt-builder-sheet.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
