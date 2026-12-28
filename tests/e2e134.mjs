// Phase 15 E2E: the Arabic assistant — six commands that run real checks, an alignment change that
// waits for approval through the edit engine, a reference comparison with numbers, and an honest
// "I do not know that command" instead of a guess.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile134-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('text', { text: 'عنوان', x: 40, y: 60, w: 600, h: 120, size: 88, font: 'Cairo', color: '#111111', direction: 'rtl' });
  s.addLayer('text', { text: 'سطر', x: 40, y: 210, w: 400, h: 60, size: 34, font: 'Cairo', color: '#333333', direction: 'rtl' });
  s.addLayer('text', { text: 'صغير', x: 40, y: 300, w: 200, h: 30, size: 9, font: 'Tajawal', color: '#555555' });
  s.addLayer('shape', { shape: 'rect', x: 44, y: 700, w: 300, h: 60, fill: '#d92b2b' });
  s.addLayer('shape', { shape: 'rect', x: 40, y: 800, w: 300, h: 60, fill: '#2b4bd9' });
  s.commit('setup');
  window.__pixexls.ui.openSheet('assistant');
});
await wait(500);

const ask = async (text) => page.evaluate(async (t) => {
  const input = document.querySelector('#as-input');
  input.value = t;
  document.querySelector('#as-run').click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    if (!document.querySelector('#as-out-group').hidden && document.querySelector('#as-out').textContent.trim()) break;
  }
  await new Promise((r) => setTimeout(r, 200));
  return {
    title: document.querySelector('#as-title').textContent.trim(),
    text: document.querySelector('#as-out').textContent,
    buttons: [...document.querySelectorAll('#as-actions button')].map((b) => b.textContent)
  };
}, text);

// The panel must show every quick command the engine knows — counting against the engine keeps this
// test honest when a command is added, instead of pinning a number that drifts.
const sheetOpen = await page.evaluate(async () => {
  const ae = await import(new URL('js/engines/assistant-engine.js', document.baseURI).href);
  return { buttons: document.querySelectorAll('[data-cmd]').length, engine: ae.QUICK_COMMANDS.length, hasInput: !!document.querySelector('#as-input') };
});
check('لوحة المساعد بتفتح وفيها أوامر سريعة', sheetOpen.hasInput && sheetOpen.buttons === sheetOpen.engine, `${sheetOpen.buttons}/${sheetOpen.engine} أمر`);

const analyse = await ask('حلل التصميم');
check('«حلل التصميم» بيجاوب بأرقام', /المقاس/.test(analyse.text) && /1080/.test(analyse.text), analyse.text.slice(0, 60));
check('وبيقول عدد الطبقات', /طبقات:\s*5/.test(analyse.text.replace(/\s+/g, ' ')), '');
check('وبيعرض التشخيص', /التشخيص/.test(analyse.text), '');
check('وفيه زرار يفتح لوحة التحليل', analyse.buttons.some((b) => /لوحة التحليل/.test(b)), analyse.buttons.join(' · '));

const typo = await ask('افحص الخطوط');
check('«افحص الخطوط» بيعدّ الخطوط', /Cairo/.test(typo.text) && /Tajawal/.test(typo.text), typo.text.slice(0, 80));
check('وبيذكر المقاسات', /المقاسات/.test(typo.text), '');
check('وبيلاحظ النص الصغير ٩px', /9px|٩/.test(typo.text), '');
check('وبيلاحظ إن فيه خط زيادة', /خطين|3 خط|٣ خط/.test(typo.text) || /حاجة تستاهل/.test(typo.text), '');

const gaps = await ask('اعرض الفراغات');
check('«اعرض الفراغات» بيرجّع تغطية الفراغ', /تغطية الفراغ/.test(gaps.text), gaps.text.slice(0, 60));

const layers = await ask('كام طبقة عندي');
check('«كام طبقة عندي» بيعدّها', /الإجمالي:\s*5/.test(layers.text), layers.text.slice(0, 40));

const unknown = await ask('اعمل قهوة');
check('الأمر الغريب بيترفض بصراحة', /مش فاهم الأمر ده/.test(unknown.title), unknown.title);
check('وبيعرض اللي بيفهمه', /حلل التصميم/.test(unknown.text) && /قارن بالمرجع/.test(unknown.text), '');

// Alignment goes through the edit engine: staged first, nothing applied.
const before = await page.evaluate(() => {
  const s = window.__pixexls.store;
  return { xs: s.doc.layers.map((l) => l.x).join(','), history: s.history.stack.length };
});
const align = await ask('حسّن المحاذاة');
check('«حسّن المحاذاة» بيرحّل تعديل بدل ما ينفذه', /محتاج موافقتك/.test(align.title), align.title);
check('وبيقول إن مفيش حاجة اتغيّرت', /مفيش حاجة اتغيّرت/.test(align.text), '');
const stagedNow = await page.evaluate(() => ({ staged: window.__pixexls.store.hasStagedEdits, xs: window.__pixexls.store.doc.layers.map((l) => l.x).join(','), history: window.__pixexls.store.history.stack.length }));
check('والمستند زي ما هو بعد الاقتراح', stagedNow.xs === before.xs && stagedNow.history === before.history, `${before.history} → ${stagedNow.history}`);
check('والتعديل مرحّل فعلًا', stagedNow.staged === true, String(stagedNow.staged));

const approved = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('#as-actions button')].find((b) => b.textContent.trim() === 'تطبيق');
  btn.click();
  await new Promise((r) => setTimeout(r, 600));
  const s = window.__pixexls.store;
  return { xs: s.doc.layers.map((l) => l.x).join(','), history: s.history.stack.length, text: document.querySelector('#as-out').textContent };
});
check('الموافقة بتطبّق المحاذاة', approved.xs !== before.xs, `${before.xs} → ${approved.xs}`);
check('وخطوة واحدة في التاريخ', approved.history === before.history + 1, `${before.history} → ${approved.history}`);

// Reference: refused honestly until one is attached, then compared with numbers.
const noRef = await ask('قارن بالمرجع');
check('«قارن بالمرجع» بيطلب صورة مرجع', /محتاج صورة مرجع/.test(noRef.text), noRef.text.slice(0, 60));
const withRef = await page.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 600, 600);
  x.fillStyle = '#111111'; x.fillRect(60, 60, 480, 120);
  x.fillStyle = '#d92b2b'; x.fillRect(60, 420, 300, 80);
  window.__pixexls.store.setReference({ src: c.toDataURL('image/png'), name: 'ref.png', w: 600, h: 600 });
  const input = document.querySelector('#as-input');
  input.value = 'قارن بالمرجع';
  document.querySelector('#as-run').click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    if (/100/.test(document.querySelector('#as-title').textContent)) break;
  }
  return { title: document.querySelector('#as-title').textContent, text: document.querySelector('#as-out').textContent };
});
check('مع مرجع بيطلع درجة مقارنة', /\/100/.test(withRef.title), withRef.title);
check('وبيقيس الألوان والنسبة', /الألوان/.test(withRef.text) && /المقاس/.test(withRef.text), withRef.text.slice(0, 60));
check('وبيقول إنها مش تقليد', /مش تقليد|مش حكم/.test(withRef.text), '');

const saved = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const modelled = s.doc.reference;
  return { has: !!modelled, w: modelled && modelled.w };
});
check('المرجع محفوظ مع المستند', saved.has === true && saved.w === 600, JSON.stringify(saved));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e134.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
