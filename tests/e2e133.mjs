// Phase 16 E2E: the edit engine — a proposed change is staged, nothing is applied without an
// explicit Apply, Cancel leaves the document untouched, and Apply lands as one undoable step.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile133-')) });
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
  s.addLayer('shape', { shape: 'rect', x: 3, y: 3, w: 300, h: 200, fill: '#333333' });
  s.addLayer('text', { text: 'نص', x: 30, y: 400, w: 300, h: 60, size: 30, color: '#eeeeee' });
  s.commit('setup');
  window.__pixexls.ui.openSheet('analysis');
});
await page.evaluate(async () => {
  document.querySelector('#an-run').click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    if (document.querySelectorAll('[data-preview]').length) break;
  }
});

const state = () => page.evaluate(() => {
  const s = window.__pixexls.store;
  return {
    xs: s.doc.layers.map((l) => `${l.id}:${l.x},${l.y},${l.color || ''}`).join('|'),
    history: s.history ? s.history.stack.length : -1,
    staged: s.hasStagedEdits,
    rows: s.stagedEditRows().length,
    bar: !document.querySelector('#an-staged').hidden,
    barText: document.querySelector('#an-staged').textContent
  };
});

const before = await state();
check('قبل أي حاجة مفيش تعديل مرحّل', before.staged === false && before.bar === false, `${before.staged}/${before.bar}`);

// Preview stages the change — and changes nothing.
await page.evaluate(() => document.querySelector('[data-preview]').click());
await wait(300);
const staged = await state();
check('المعاينة بترحّل التعديل', staged.staged === true && staged.rows > 0, `${staged.rows} صف`);
check('وشريط الموافقة بيظهر', staged.bar === true, '');
check('وبيقول صريح إن مفيش حاجة اتغيّرت', /لسه مفيش حاجة اتغيّرت/.test(staged.barText), staged.barText.slice(0, 40));
check('والمستند زي ما هو', staged.xs === before.xs, '');
check('والتاريخ مااتغيّرش', staged.history === before.history, `${before.history} → ${staged.history}`);

// Cancel throws it away.
await page.evaluate(() => document.querySelector('#an-staged-cancel').click());
await wait(300);
const cancelled = await state();
check('الإلغاء بيشيل التعديل المرحّل', cancelled.staged === false && cancelled.bar === false, '');
check('والمستند لسه زي ما هو', cancelled.xs === before.xs, '');
check('والتاريخ لسه زي ما هو', cancelled.history === before.history, `${before.history} → ${cancelled.history}`);

// Stage again, then approve.
await page.evaluate(() => document.querySelector('[data-preview]').click());
await wait(200);
await page.evaluate(() => document.querySelector('#an-staged-apply').click());
await wait(900);
const applied = await state();
check('التطبيق بيغيّر المستند فعلًا', applied.xs !== before.xs, '');
check('والتعديل المرحّل بيتفضّى', applied.staged === false, '');
check('وخطوة واحدة بس في التاريخ', applied.history === before.history + 1, `${before.history} → ${applied.history}`);

const undone = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.undo();
  await new Promise((r) => setTimeout(r, 300));
  return { xs: s.doc.layers.map((l) => `${l.id}:${l.x},${l.y},${l.color || ''}`).join('|'), history: s.history.stack.length };
});
check('الـUndo بيرجّع الحالة اللي قبل التطبيق', undone.xs === before.xs, '');

const redone = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.redo();
  await new Promise((r) => setTimeout(r, 300));
  return s.doc.layers.map((l) => `${l.id}:${l.x},${l.y},${l.color || ''}`).join('|');
});
check('والـRedo بيرجّع التعديل', redone === applied.xs, '');

const guard = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.clearStagedEdits();
  return s.applyStagedEdits();
});
check('مفيش تطبيق من غير تعديل مرحّل', guard.ok === false && guard.reason === 'nothingStaged', JSON.stringify(guard));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e133.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
