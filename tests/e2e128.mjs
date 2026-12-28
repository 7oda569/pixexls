// Phase 11j E2E: type the headline right where you generated the picture — no hunting for the
// text panel — and the layer follows the typing, coalesced into one undo step.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile128-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const flow = await page.evaluate(async () => {
  const bytes = new Uint8Array([255, 216, 255, 0]);
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([bytes], { type: 'image/jpeg' }) });
  const ui = window.__pixexls.ui;
  ui.openSheet('prompt');
  await new Promise((r) => setTimeout(r, 350));
  const idea = document.querySelector('#pb-idea');
  idea.value = 'كوب قهوة على طاولة خشب';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#pb-build').click();
  document.querySelector('#pb-generate').click();
  await new Promise((r) => setTimeout(r, 350));
  const rowBefore = document.querySelector('#ai-headline-row').hidden;
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 900));
  document.querySelector('#ai-add').click();
  await new Promise((r) => setTimeout(r, 300));
  const rowBeforeTitle = document.querySelector('#ai-headline-row').hidden;
  document.querySelector('#ai-title').click();
  await new Promise((r) => setTimeout(r, 800));
  const rowAfter = document.querySelector('#ai-headline-row').hidden;
  const field = document.querySelector('#ai-headline');
  const placeholderText = [...window.__pixexls.store.doc.layers].filter((l) => l.type === 'text').slice(-1)[0].text;
  const historyBefore = window.__pixexls.store.historyState().depth;
  // type like a person
  for (const ch of 'قهوة الصباح') {
    field.value += ch;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
  }
  const typed = [...window.__pixexls.store.doc.layers].filter((l) => l.type === 'text').slice(-1)[0].text;
  const historyAfter = window.__pixexls.store.historyState().depth;
  return { rowBefore, rowBeforeTitle, rowAfter, placeholderText, typed, historyBefore, historyAfter, focused: document.activeElement === field };
});
check('الخانة مخفية قبل العنوان', flow.rowBefore === true && flow.rowBeforeTitle === true, `${flow.rowBefore}/${flow.rowBeforeTitle}`);
check('وبتظهر بعد ما العنوان يتحط', flow.rowAfter === false, String(flow.rowAfter));
check('والعنوان بيبدأ كنص بديل واضح', /عنوانك/.test(flow.placeholderText), flow.placeholderText);
check('والكتابة بتوصل للطبقة على التصميم', flow.typed === 'قهوة الصباح', flow.typed);
check('والكتابة كلها خطوة تراجع واحدة مش خطوة لكل حرف', flow.historyAfter - flow.historyBefore <= 2, `خطوات: ${flow.historyAfter - flow.historyBefore}`);
check('والخانة بقت في الفوكس بعد الإضافة', flow.focused === true, String(flow.focused));

// emptying the field falls back to the placeholder instead of an invisible layer
const cleared = await page.evaluate(async () => {
  const field = document.querySelector('#ai-headline');
  field.value = '';
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  return [...window.__pixexls.store.doc.layers].filter((l) => l.type === 'text').slice(-1)[0].text;
});
check('ولو مسحت النص بيرجع النص البديل بدل طبقة فاضية', /عنوانك/.test(cleared), cleared);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
