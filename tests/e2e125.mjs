// Phase 11g E2E: prompt history on the device, and getting the generated picture out.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile125-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

// the module itself: newest first, no duplicates, capped
const mod = await page.evaluate(async () => {
  const H = await import(new URL('js/engines/prompt-history.js', location.href).href + '?t=' + Date.now());
  H.clearPrompts();
  const empty = H.listPrompts().length;
  for (let i = 0; i < 25; i++) H.addPrompt({ prompt: `prompt ${i}`, idea: `فكرة ${i}`, design: 'post', ratio: '4:5' });
  const list = H.listPrompts();
  H.addPrompt({ prompt: 'prompt 24', idea: 'مكرر', design: 'story', ratio: '9:16' });
  const afterDup = H.listPrompts();
  H.clearPrompts();
  return { empty, len: list.length, first: list[0].prompt, dupLen: afterDup.length, dupFirst: afterDup[0].idea, after: H.listPrompts().length };
});
check('البداية فاضية', mod.empty === 0, String(mod.empty));
check('السجل بيحفظ ٢٠ كحد أقصى', mod.len === 20, String(mod.len));
check('الأحدث الأول', mod.first === 'prompt 24', mod.first);
check('نفس البرومبت مابيتكررش — بيتحدّث مكانه', mod.dupLen === 20 && mod.dupFirst === 'مكرر', `${mod.dupLen}/${mod.dupFirst}`);
check('والمسح بيرجّعه فاضي', mod.after === 0, String(mod.after));

// through the panel: build saves, restore brings it back
await page.evaluate(() => window.__pixexls.ui.openSheet('prompt'));
await wait(500);
const panel = await page.evaluate(async () => {
  const H = await import(new URL('js/engines/prompt-history.js', location.href).href + '?t=' + Date.now());
  H.clearPrompts();
  window.__pixexls.ui.openSheet('prompt');
  return true;
});
await wait(500);
await page.evaluate(() => {
  const idea = document.querySelector('#pb-idea');
  idea.value = 'كوب قهوة على طاولة خشب، غروب';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  const story = [...document.querySelectorAll('[data-opt-key="design"]')].find((b) => b.dataset.optVal === 'story');
  story.click();
  document.querySelector('#pb-build').click();
});
await wait(500);
const saved = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#pb-history [data-history-restore]')].length;
  const text = document.querySelector('#pb-history').textContent;
  return { rows, text: text.slice(0, 80) };
});
check('البناء بيحفظ البرومبت ويظهر في السجل', saved.rows === 1 && /كوب قهوة/.test(saved.text), saved.text.slice(0, 40));

await page.evaluate(() => {
  const idea = document.querySelector('#pb-idea');
  idea.value = '';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-history-restore]').click();
});
await wait(400);
const restored = await page.evaluate(() => ({
  idea: document.querySelector('#pb-idea').value,
  out: document.querySelector('#pb-out').value,
  designOn: [...document.querySelectorAll('[data-opt-key="design"].on')].map((b) => b.dataset.optVal)
}));
check('«رجّعه» بيرجّع الفكرة والبرومبت والنوع', /كوب قهوة/.test(restored.idea) && /--ar 9:16/.test(restored.out) && restored.designOn[0] === 'story', `${restored.designOn} · ${restored.out.slice(-10)}`);

// the download button appears with a generated picture
const dl = await page.evaluate(async () => {
  const bytes = new Uint8Array([255, 216, 255, 0]);
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([bytes], { type: 'image/jpeg' }) });
  window.__pixexls.ui.openSheet('ai');
  await new Promise((r) => setTimeout(r, 400));
  const prompt = document.querySelector('#ai-prompt');
  prompt.value = 'a cup of coffee';
  const before = document.querySelector('#ai-download').hidden;
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 900));
  const after = document.querySelector('#ai-download').hidden;
  let downloaded = false;
  const click = document.createElement('a').click.bind(document.createElement('a'));
  HTMLAnchorElement.prototype.click = function () { if (this.download) downloaded = true; };
  document.querySelector('#ai-download').click();
  return { before, after, downloaded };
});
check('زرار تنزيل الصورة مخفي قبل التوليد وظاهر بعده', dl.before === true && dl.after === false, `${dl.before}/${dl.after}`);
check('وبينزّل ملف مش بيفضل صامت', dl.downloaded === true, String(dl.downloaded));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
