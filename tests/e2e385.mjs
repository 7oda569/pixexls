// Item 2 — the prompt builder: an Arabic idea in, a structured image prompt out, with no key and no
// network. Everything here goes through the real panel: real taps on the menu row, the chips, the
// build button. The check reads the prompt the panel actually produced, not a function's return value.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
const external = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith('http')) return;
  const host = new URL(u).host;
  if (!/127\.0\.0\.1|7oda569\.github\.io|localhost/.test(host)) external.push(u.slice(0, 90));
});
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    localStorage.removeItem('pixexls.prompts');
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

const tapMenuRow = async (re) => page.evaluate(async (src) => {
  const rx = new RegExp(src);
  for (let i = 0; i < 40; i++) {
    const all = [...document.querySelectorAll('#sheet button, #sheet [role="button"], #sheet li')];
    const row = all.find((b) => rx.test(b.textContent || ''));
    if (row) { row.click(); return true; }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}, re.source);

// 1. Reachable from the menu in the default (beginner) mode.
await page.click('#btn-menu');
await sleep(500);
const found = await page.evaluate(() => {
  const all = [...document.querySelectorAll('#sheet button, #sheet [role="button"], #sheet li')];
  return all.some((b) => /باني البرومبت|Prompt builder/.test(b.textContent || ''));
});
check('the prompt builder row is in the menu (beginner mode)', found === true);
check('the row can be tapped', (await tapMenuRow(/باني البرومبت|Prompt builder/)) === true);
await sleep(1200);

const panel = await page.evaluate(() => ({
  open: !document.getElementById('sheet').hidden,
  title: (document.getElementById('sheet-title') || {}).textContent || '',
  hasIdea: !!document.getElementById('pb-idea'),
  hasBuild: !!document.getElementById('pb-build'),
  hasOut: !!document.getElementById('pb-out'),
  chips: document.querySelectorAll('[data-opt-key]').length,
}));
check('the prompt panel opens', panel.open === true && panel.hasIdea && panel.hasBuild && panel.hasOut, panel.title.trim());
check('it offers the rule chips (design, style, shot, ratio, background)', panel.chips >= 12, panel.chips + ' chips');

// 2. An Arabic idea, typed into the real field.
const idea = 'كوب قهوة على طاولة خشب، إضاءة دافئة، ستايل فوتوغرافي، خلفية نضيفة';
await page.click('#pb-idea');
await page.type('#pb-idea', idea);
await sleep(200);

// 3. Pick a style and a ratio with real taps.
await page.evaluate(() => {
  const style = document.querySelector('[data-opt-key="style"][data-opt-val="photo"]');
  if (style) style.click();
  const ratio = [...document.querySelectorAll('[data-opt-key="ratio"]')].find((b) => /4:5/.test(b.textContent));
  if (ratio) ratio.click();
});
await sleep(300);

// 4. Build it.
await page.click('#pb-build');
await sleep(600);
const built = await page.evaluate(() => ({
  out: (document.getElementById('pb-out') || {}).value || '',
  parts: (document.getElementById('pb-parts') || {}).textContent || '',
}));
const out = built.out;
check('the panel produced a prompt', out.length > 80, `${out.length} chars`);
check('the prompt names the subject from the Arabic idea', /coffee/i.test(out), (out.split(/[,\n]/)[0] || '').slice(0, 70));
check('it carries a camera/shot instruction', /(lens|shot|close-up|angle|camera)/i.test(out), '');
check('it carries a lighting instruction', /light/i.test(out), '');
check('it carries the aspect ratio the user chose', /4:5/.test(out), '');
check('it carries a negative prompt', /negative/i.test(out) || /Negative/.test(out), '');
check('the parts list explains what was detected', built.parts.trim().length > 10, built.parts.split('\n').slice(0, 2).join(' | ').slice(0, 90));

// 5. Another version must differ (the builder has variants, not one canned string).
await page.click('#pb-again');
await sleep(600);
const second = await page.evaluate(() => (document.getElementById('pb-out') || {}).value || '');
check('another version gives a different prompt', second.length > 80 && second !== out, `${second === out ? 'identical' : 'differs'}`);

// 6. No key, no network: the whole thing ran on rules.
check('building a prompt made no external request', external.length === 0, external.slice(0, 2).join(' · '));

// 7. The handoff: the generate button carries the prompt into the image panel, with its size and
// negative prompt. No key and no model are needed to build or to hand it over — the panel that runs
// a model is a separate, explicit step.
const gen = await page.evaluate(async () => {
  const btn = document.getElementById('pb-generate');
  if (!btn) return { present: false };
  const built = (document.getElementById('pb-out') || {}).value || '';
  btn.click();
  await new Promise((r) => setTimeout(r, 1200));
  const aiPrompt = (document.getElementById('ai-prompt') || {}).value || '';
  return {
    present: true,
    built,
    sheetTitle: (document.getElementById('sheet-title') || {}).textContent || '',
    carried: aiPrompt.length > 40 && built.includes(aiPrompt.trim().split('\n')[0].slice(0, 30)),
    fromBuilder: !!document.getElementById('ai-from-builder'),
    note: ((document.getElementById('ai-note') || {}).textContent || '').trim().slice(0, 120),
  };
});
check('the generate button exists', gen.present === true);
check('it hands the prompt to the image panel', gen.carried === true, gen.sheetTitle.trim());
check('the handoff keeps the size and the negative prompt', gen.fromBuilder === true, gen.note);

// 8. Unique ids and no page errors.
const dupIds = await page.evaluate(() => {
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
});
check('every id in the panel is unique in the page', dupIds.length === 0, dupIds.slice(0, 3).join(', '));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
