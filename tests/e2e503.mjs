// The person lock (recipe item 6): 2–3 pictures measured on the device must produce a written face lock at
// the top of the prompt — and must refuse to lock when the pictures are not the same person.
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
  await window.__pixexls.ui.openSheet('artDirector'); await w(800);
  // Two pictures of "the same person": a warm skin tone over a dark background, one slightly warmer.
  const makeFile = async (skin, bg, name) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 400;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 320, 400);
    x.fillStyle = skin; x.beginPath(); x.ellipse(160, 180, 90, 115, 0, 0, Math.PI * 2); x.fill();
    x.fillRect(70, 300, 180, 100);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new File([blob], name, { type: 'image/png' });
  };
  const setFiles = async (files) => {
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    const input = document.querySelector('#ad-ref-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await w(1800);
  };
  const same = [await makeFile('#C08A63', '#20242B', 'a.png'), await makeFile('#B98257', '#1E2228', 'b.png')];
  await setFiles(same);
  const noteSame = (document.querySelector('#ad-ref-note')?.textContent || '').trim();
  const lockSame = (document.querySelector('#ad-ref-lock')?.textContent || '').trim();
  const chips = [...document.querySelectorAll('#ad-ref-list .chip')].map((c) => c.textContent.trim());
  document.querySelector('#ad-subject').value = 'portrait of the man, shoulders up, plain backdrop';
  document.querySelector('#ad-build').click(); await w(900);
  const promptLocked = document.querySelector('#ad-prompt')?.value || '';
  // Now two pictures that cannot be the same person under one light.
  await setFiles([await makeFile('#F2D7C4', '#20242B', 'c.png'), await makeFile('#4A2E1E', '#E8E8E8', 'd.png')]);
  const lockMixed = (document.querySelector('#ad-ref-lock')?.textContent || '').trim();
  document.querySelector('#ad-build').click(); await w(800);
  const promptMixed = document.querySelector('#ad-prompt')?.value || '';
  return { noteSame, lockSame, chips, promptLocked, lockMixed, promptMixed };
});

check('١ · الصورتين اتقريت على الجهاز', /اتقاست/.test(out.noteSame), out.noteSame);
check('٢ · القفل اتكتب بلون جلد وهيكس', /مقفول/.test(out.lockSame) && /#[0-9A-F]{6}/.test(out.lockSame), out.lockSame.slice(0, 90));
check('٣ · كل صورة ليها سيب في اللوحة', out.chips.length === 2, out.chips.join(' · ').slice(0, 70));
check('٤ · القفل أول حاجة في البرومبت', out.promptLocked.trim().startsWith('FACE & SKIN LOCK'), out.promptLocked.slice(0, 60));
check('٥ · والهيكس اللي في القفل هو اللي في البرومبت', (out.lockSame.match(/#[0-9A-F]{6}/) || [''])[0] === (out.promptLocked.match(/#[0-9A-F]{6}/) || [''])[0], (out.promptLocked.match(/#[0-9A-F]{6}/) || [''])[0]);
check('٦ · الصور المختلفة مش بتتقفل', /مختلفة|مش مقفول/.test(out.lockMixed), out.lockMixed.slice(0, 90));
check('٧ · وبرومبت الصور المختلفة مفيهوش قفل كاذب', !out.promptMixed.includes('FACE & SKIN LOCK'), out.promptMixed.slice(0, 60));
check('٨ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ad-ref-lock')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 600));
await p.screenshot({ path: '/downloads/person-lock-0149-81.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
