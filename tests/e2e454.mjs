// The reference picture, driven from the interface: choose a file, read the measurements the panel
// shows, build, and check the numbers that came from the picture are in the prompt and marked as
// measured. The file input is the real one a person taps — not a function called from the console.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const PHOTO = process.env.PHOTO || '/downloads/stadium.jpg';
const PHOTO2 = process.env.PHOTO2 || '/downloads/portrait-public-domain-714a4c6f.jpg';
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

// open the sheet from the menu
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(800);
  document.querySelector('#btn-menu')?.click(); await w(700);
  document.querySelector('[data-open-sheet="promptBuilder"]')?.click(); await w(1000);
});

const measure = async (path) => {
  const input = await p.$('#pb-ref-file');
  await input.uploadFile(path);
  await p.evaluate(() => document.querySelector('#pb-ref-file').dispatchEvent(new Event('change', { bubbles: true })));
  await new Promise((r) => setTimeout(r, 2500));
  return p.evaluate(() => ({
    note: document.querySelector('#pb-ref-note')?.textContent || '',
    chips: [...document.querySelectorAll('#pb-ref-out .chip')].map((c) => c.textContent.trim()),
    text: document.querySelector('#pb-ref-out')?.textContent || ''
  }));
};

// 1 · a real photo is measured and the values appear
await p.evaluate(async () => {
  const ta = document.querySelector('#pb-idea');
  ta.value = 'بوستر رياضي في استاد بالليل';
  document.querySelector('#pb-preset-sports-matchday')?.click();
  await new Promise((r) => setTimeout(r, 400));
});
const a = await measure(PHOTO);
check('1 · الصورة اتقاست وظهرت القيم', a.chips.length >= 4 && /اتقاست|Measured/.test(a.note), a.note);
check('2 · ألوان بالهيكس موجودة', a.chips.some((c) => /#[0-9A-F]{6}/.test(c)), a.chips[0]);
check('3 · اتجاه الإضاءة بالدرجة', a.chips.some((c) => /°/.test(c)), a.chips[1]);
check('4 · الكلفن موسوم تقديري', a.chips.some((c) => /K/.test(c) && /تقديري|estimate/.test(c)), a.chips[2]);
check('5 · التباين بالـstops', a.chips.some((c) => /stops/.test(c)), a.chips[3]);

// 6 · the prompt now carries the measured values, marked as measured
const built = await p.evaluate(async () => {
  document.querySelector('#pb-build')?.click();
  await new Promise((r) => setTimeout(r, 700));
  return {
    prompt: document.querySelector('#pb-prompt').value,
    sections: document.querySelector('#pb-sections').textContent,
    hexes: [...document.querySelectorAll('#pb-sections .chip')].map((c) => c.textContent.trim()).filter((t) => /#[0-9A-F]{6}/.test(t))
  };
});
const hexInChip = built.hexes.map((h) => (h.match(/#[0-9A-F]{6}/) || [])[0]).filter(Boolean);
check('6 · الهيكس المقاس دخل البرومبت', hexInChip.length > 0 && hexInChip.some((h) => built.prompt.includes(h)), hexInChip.join(' | '));
check('7 · وموسوم إنه مقاس', /مقاس|measured|اتقاس/.test(built.sections), built.sections.slice(-120));

// 8 · a second, differently lit picture gives different numbers (the measurement is real, not a constant)
const c = await measure(PHOTO2);
check('8 · صورة تانية بأرقام مختلفة', JSON.stringify(a.chips) !== JSON.stringify(c.chips), `${a.chips[0]} ↔ ${c.chips[0]}`);
check('9 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/reference-measure.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
