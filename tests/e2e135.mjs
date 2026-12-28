// Phase 14 E2E: the 14-step analysis path — every step runs its real work, ticks only when that work
// happened, and the whole path can be walked from opening a design to downloading the report.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile135-')) });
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
  s.addLayer('text', { text: 'عنوان', x: 4, y: 4, w: 600, h: 120, size: 88, color: '#111111', direction: 'rtl' });
  s.addLayer('text', { text: 'سطر', x: 8, y: 200, w: 400, h: 60, size: 34, color: '#333333', direction: 'rtl' });
  s.addLayer('shape', { shape: 'rect', x: 6, y: 700, w: 300, h: 60, fill: '#d92b2b' });
  s.commit('setup');
  window.__pixexls.ui.openSheet('workflow');
});
await wait(500);

const count = () => page.evaluate(() => document.querySelector('#wf-count').textContent.trim());
const rows = await page.evaluate(() => document.querySelectorAll('[data-step]').length);
check('المسار فيه ١٤ خطوة', rows === 14, `${rows} خطوة`);
check('وبيبدأ من ٠', (await count()) === '0/14', await count());

const runStep = async (id, ms = 900) => page.evaluate(async (sid, t) => {
  const btn = document.querySelector(`[data-step="${sid}"]`);
  btn.click();
  await new Promise((r) => setTimeout(r, t));
  return { count: document.querySelector('#wf-count').textContent.trim() };
}, id, ms);

// Walk the path in order.
const steps = ['open', 'analyse', 'colours', 'fonts', 'gaps', 'geometry', 'layout', 'diagnosis', 'suggestions'];
for (const id of steps) await runStep(id, 1200);
const afterNine = await count();
check('٩ خطوات اتعملوا بالترتيب', afterNine === '9/14', afterNine);

const notes = await page.evaluate(() => {
  const wf = window.__pixexls.store.workflow;
  return { done: [...wf.done], notes: wf.notes };
});
check('كل خطوة كتبت نتيجتها بالأرقام', /ms|لون|خط/.test(notes.notes.analyse || '') && /مقاس/.test(notes.notes.fonts || '') && /100/.test(notes.notes.layout || ''), JSON.stringify(notes.notes).slice(0, 120));

// Preview stages, apply lands one history step.
const beforeApply = await page.evaluate(() => window.__pixexls.store.history.stack.length);
await runStep('preview');
const stagedState = await page.evaluate(() => ({ staged: window.__pixexls.store.hasStagedEdits, history: window.__pixexls.store.history.stack.length }));
check('خطوة المعاينة بترحّل تعديل', stagedState.staged === true, String(stagedState.staged));
check('والمعاينة مابتدخلش التاريخ', stagedState.history === beforeApply, `${beforeApply} → ${stagedState.history}`);
await runStep('apply');
const appliedState = await page.evaluate(() => ({ staged: window.__pixexls.store.hasStagedEdits, history: window.__pixexls.store.history.stack.length }));
check('والتطبيق خطوة واحدة', appliedState.staged === false && appliedState.history === beforeApply + 1, `${beforeApply} → ${appliedState.history}`);

// Reference without one is refused honestly.
const refStep = await page.evaluate(async () => {
  document.querySelector('[data-step="reference"]').click();
  await new Promise((r) => setTimeout(r, 600));
  return { note: window.__pixexls.store.workflow.notes.reference || '', done: window.__pixexls.store.workflow.done.has('reference') };
});
check('المقارنة من غير مرجع بتترفض بصراحة', /مفيش صورة مرجع/.test(refStep.note) && refStep.done === false, refStep.note.slice(0, 50));

// With a reference it compares.
const refDone = await page.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 600, 600);
  x.fillStyle = '#111111'; x.fillRect(50, 50, 500, 140);
  window.__pixexls.store.setReference({ src: c.toDataURL('image/png'), name: 'ref.png', w: 600, h: 600 });
  document.querySelector('[data-step="reference"]').click();
  await new Promise((r) => setTimeout(r, 1200));
  return { note: window.__pixexls.store.workflow.notes.reference || '', done: window.__pixexls.store.workflow.done.has('reference') };
});
check('ومع مرجع بتطلع درجة', refDone.done === true && /\/100/.test(refDone.note), refDone.note.slice(0, 40));

const smart = await runStep('smartLayers', 1600);
check('خطوة الطبقات بتكشف عناصر', /عنصر مكتشف/.test(await page.evaluate(() => window.__pixexls.store.workflow.notes.smartLayers || '')), '');

const reportStep = await page.evaluate(async () => {
  let clicked = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { clicked = this.download; };
  document.querySelector('[data-step="report"]').click();
  await new Promise((r) => setTimeout(r, 900));
  HTMLAnchorElement.prototype.click = orig;
  return { download: clicked, note: window.__pixexls.store.workflow.notes.report || '', count: document.querySelector('#wf-count').textContent.trim() };
});
check('التقرير بيتنزّل كملف .md', /\.md$/.test(reportStep.download || ''), String(reportStep.download));
check('والمسار كامل ١٤/١٤', reportStep.count === '14/14', reportStep.count);
check('ومفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e135.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
