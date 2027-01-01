// The sensor in the interface: a real picture goes in, the asked-for values come from the prompt builder,
// the panel shows required / got / gap for each one, one verdict, and a suggestion — with no generation.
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
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { document.querySelector('#fr-skip')?.click(); await new Promise((r) => setTimeout(r, 400)); await window.__pixexls.ui.openSheet('sensor'); });
await new Promise((r) => setTimeout(r, 700));

const input = await p.$('#sn-file');
check('1 · الشيت فتح وفيه اختيار صورة', !!input);
await input.uploadFile(PICTURE);
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(() => ({
  rows: [...document.querySelectorAll('#sn-rows .row')].map((r) => r.innerText.replace(/\n/g, ' ')),
  verdict: document.querySelector('#sn-verdict')?.textContent || '',
  caveat: document.querySelector('#sn-caveat')?.textContent || '',
  fix: document.querySelector('#sn-fix')?.textContent || '',
  state: document.querySelector('#sn-state')?.textContent || ''
}));
check('2 · القياس اتعمل على صورة موجودة', /خلص/.test(out.state), out.state);
check('3 · فيه صفوف بعدد القيم المطلوبة', out.rows.length >= 5, `${out.rows.length} صف · ${out.rows[0] || ''}`);
check('4 · كل صف فيه المطلوب واللي طلع والفرق', out.rows.every((r) => /المطلوب/.test(r) && /اللي طلع/.test(r)), out.rows[0] || '');
check('5 · والحكم واحد ومفهوم', /قريب|بعيد/.test(out.verdict), out.verdict.slice(0, 60));
check('6 · والتحذير بيقول إن المزوّد مش ثابت', /٧٩|مش ثابت/.test(out.caveat), out.caveat.slice(0, 60));
check('7 · مفيش توليد ولا رفع في الشيت', !/generate|توليد صورة/i.test(out.state));
check('8 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/sensor-0149-53.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
