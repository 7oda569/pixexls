// Task 2-D E2E: the text provider wired into the editor — prompt building per task, the AI block in
// the text panel, an honest "waiting for the key" answer, and no design change without approval.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile138-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const prompts = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/text-tasks.js', document.baseURI).href);
  const doc = { width: 1080, height: 1080, layers: [{ type: 'text', name: 'عنوان' }, { type: 'shape', name: 'شكل' }] };
  return {
    rewrite: m.buildPrompt('rewrite', { text: 'نص عربي طويل شوية', doc }),
    titles: m.buildPrompt('titles', { text: 'عنوان', doc }),
    describe: m.buildPrompt('describe', { text: '', doc }),
    english: m.buildPrompt('rewrite', { text: 'hello world', doc }),
    cleaned: m.cleanResult('```\n"نص نضيف"\n```'),
    titlesList: m.splitTitles('1. أول\n2. تاني\n3. تالت')
  };
});
check('برومبت إعادة الصياغة عربي ومختصر', /بالعربية/.test(prompts.rewrite.system) && /أقل كلمات/.test(prompts.rewrite.system), prompts.rewrite.system.slice(0, 40));
check('وبرومبت العناوين بيطلب ٥', /٥/.test(prompts.titles.system), prompts.titles.system.slice(0, 40));
check('ووصف التصميم بياخد سياق الطبقات', /1080×1080/.test(prompts.describe.prompt) && /text:عنوان/.test(prompts.describe.prompt), prompts.describe.prompt.slice(0, 60));
check('والنص الإنجليزي بيتبعت كإنجليزي', /English/.test(prompts.english.system), '');
check('وبينضّف الرد من الفنس والعلامات', prompts.cleaned === 'نص نضيف', JSON.stringify(prompts.cleaned));
check('والعناوين بتتقسم سطور', prompts.titlesList.length === 3, prompts.titlesList.join('|'));

// The block lives in the text panel and answers honestly with no key.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('text', { text: 'عنوان تجريبي', x: 40, y: 40, w: 600, h: 120, size: 64, color: '#111111' });
  s.commit('setup');
  window.__pixexls.ui.openSheet('text');
});
await wait(700);
const block = await page.evaluate(() => ({
  hasBlock: !!document.querySelector('#ai-text-block'),
  tasks: [...document.querySelectorAll('[data-ai-task]')].map((b) => b.dataset.aiTask),
  hasResult: !!document.querySelector('#ai-text-result')
}));
check('لوحة النص فيها بلوك AI', block.hasBlock === true, '');
check('وفيه ٤ مهام', block.tasks.join(',') === 'rewrite,proofread,titles,adCopy', block.tasks.join(','));

const beforeText = await page.evaluate(() => window.__pixexls.store.doc.layers[0].text);
const ran = await page.evaluate(async () => {
  document.querySelector('[data-ai-task="rewrite"]').click();
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    const note = document.querySelector('#ai-text-note').textContent || '';
    if (note && !/بيشتغل|working/.test(note)) break;
  }
  return {
    note: document.querySelector('#ai-text-note').textContent,
    outHidden: document.querySelector('#ai-text-out').hidden,
    text: window.__pixexls.store.doc.layers[0].text
  };
});
// Either the proxy holds no key (the honest "waiting" state) or it really answered — what must not
// happen is a claim of success with no text behind it.
// Three honest outcomes: no key yet, device not registered with the proxy, or a real text in the
// output box. What must never happen is a claim of success with nothing behind it.
const honestRun = /مستني المفتاح/.test(ran.note)
  || /الجهاز مش مسجّل/.test(ran.note)
  || (ran.outHidden === false && !!ran.text && ran.text !== 'نص');
check('النتيجة حقيقية: مستني مفتاح أو جهاز مش مسجّل أو نص فعلي', honestRun, `${ran.note.slice(0, 46)} · out=${ran.outHidden} · text=${String(ran.text).slice(0, 20)}`);
check('ومابيعرضش نتيجة مزيفة', ran.outHidden === true, String(ran.outHidden));
check('والتصميم مااتغيّرش', ran.text === beforeText, `${beforeText} → ${ran.text}`);

// Staging still works: a manual stage + apply changes the text in one step.
const applied = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers[0];
  const h0 = s.history.stack.length;
  s.stageSuggestion({ id: 'manual', kind: 'text', title: 'نص', why: '', changes: [{ layerId: layer.id, before: { text: layer.text }, after: { text: 'نص جديد' } }] });
  const mid = { text: s.doc.layers[0].text, history: s.history.stack.length };
  const out = s.applyStagedEdits();
  return { mid, out, text: s.doc.layers[0].text, history: s.history.stack.length, h0 };
});
check('المرحّل مابيغيّرش النص', applied.mid.text === beforeText, applied.mid.text);
check('والتطبيق بيغيّر النص فعلًا', applied.text === 'نص جديد', applied.text);
check('وخطوة واحدة في التاريخ', applied.history === applied.h0 + 1, `${applied.h0} → ${applied.history}`);

// The assistant understands "اكتب نص إعلاني" and is honest too.
const assistant = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('assistant');
  await new Promise((r) => setTimeout(r, 500));
  const input = document.querySelector('#as-input');
  input.value = 'اكتب نص إعلاني';
  document.querySelector('#as-run').click();
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    const t = document.querySelector('#as-out').textContent || '';
    if (t && !/بيشتغل/.test(t)) break;
  }
  return { title: document.querySelector('#as-title').textContent, text: document.querySelector('#as-out').textContent, buttons: [...document.querySelectorAll('#as-actions button')].map((b) => b.textContent) };
});
check('المساعد بيفهم «اكتب نص إعلاني»', /نص إعلاني/.test(assistant.title), assistant.title);
check('وبيرجّع حالة صريحة مش نص مخترع', /مستني المفتاح|مش نافع|الجهاز مش مسجّل/.test(assistant.text), assistant.text.slice(0, 60));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e138.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
