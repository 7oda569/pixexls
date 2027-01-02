// Art director (Mahmoud's recipe item 5): the panel must write the whole brief — frame, lens, rim, fill,
// angle — and the prompt the generator reads must carry those clauses. Measured on the panel's output,
// and the menu entry is checked in the real menu.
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
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  // The entry must exist in the real menu, not only in the sheet registry.
  const menuBtn = [...document.querySelectorAll('button')].find((b2) => /القائمة|menu/i.test(b2.getAttribute('aria-label') || b2.textContent || ''));
  menuBtn?.click(); await w(700);
  const menuText = document.body.innerText;
  const inMenu = /المخرج الفني/.test(menuText);
  document.querySelector('.sheet-close, #sheet-close, [data-close-sheet]')?.click(); await w(300);
  document.body.click(); await w(200);
  await window.__pixexls.ui.openSheet('artDirector'); await w(900);
  const sheetOpen = !!document.querySelector('#ad-build');
  document.querySelector('#ad-idea').value = 'لاعب كورة واقف في الاستاد بعد المباراة';
  document.querySelector('#ad-subject').value = 'footballer in a red kit, sweat on his face, stadium floodlights behind';
  document.querySelector('#ad-mood').value = 'sports';
  document.querySelector('#ad-build').click(); await w(900);
  const fields = [...document.querySelectorAll('#ad-fields .row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  const prompt = (document.querySelector('#ad-prompt')?.value || '');
  const note = (document.querySelector('#ad-note')?.textContent || '').trim();
  const promptNote = (document.querySelector('#ad-prompt-note')?.textContent || '').trim();
  // Second read: a different light and frame must change the written brief, not just the label.
  document.querySelector('#ad-frame').value = 'wide';
  document.querySelector('#ad-light').value = 'hard';
  document.querySelector('#ad-build').click(); await w(800);
  const prompt2 = (document.querySelector('#ad-prompt')?.value || '');
  return { inMenu, sheetOpen, fields, prompt, prompt2, note, promptNote, fieldsCount: fields.length };
});
const has = (s, re) => re.test(s);
check('١ · اللوحة موجودة في القايمة الحقيقية', out.inMenu === true);
check('٢ · وبتفتح', out.sheetOpen === true);
check('٣ · البريف مكتوب حقل حقل', out.fieldsCount >= 6, out.fields.slice(0, 2).join(' | ').slice(0, 90));
check('٤ · فيه فريم وعدسة', has(out.prompt, /mm lens/) && has(out.prompt, /metres|metre/), (out.prompt.match(/[^.]*mm lens[^.]*/) || [''])[0].slice(0, 70));
check('٥ · فيه إضاءة بمصادرها: مفتاح + ريم + فيل', has(out.prompt, /key light/) && has(out.prompt, /rim light/) && has(out.prompt, /fill light/), (out.prompt.match(/[^.]*rim light[^.]*/) || [''])[0].slice(0, 80));
check('٦ · فيه الزاوية', has(out.prompt, /camera at eye level|dutch tilt|three-quarter|profile/));
check('٧ · البرومبت إنجليزي ومقروء', !/[\u0600-\u06FF]/.test(out.prompt) && out.prompt.length > 200, `${out.prompt.length} حرف`);
check('٨ · تغيير الفريم والإضاءة بيغيّر البريف فعلًا', out.prompt !== out.prompt2 && has(out.prompt2, /wide establishing|hard source/), (out.prompt2.match(/[^.]*(wide establishing|hard source)[^.]*/) || [''])[0].slice(0, 70));
check('٩ · اللوحة قالت اللي عملته', out.note.length > 5, out.note.slice(0, 60));
check('١٠ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.screenshot({ path: '/downloads/art-director-0149-78.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
