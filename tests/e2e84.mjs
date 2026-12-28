import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8l E2E: the prompt builder — Arabic idea in, a full image prompt out, no model.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile84-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the panel opens from the menu
await page.evaluate(() => window.__pixexls.ui.openSheet('prompt'));
await wait(400);
const opened = await page.evaluate(() => ({
  title: document.getElementById('sheet-title').textContent.trim(),
  hasIdea: !!document.getElementById('pb-idea'),
  note: document.getElementById('pb-note').textContent.trim()
}));
check('لوحة باني البرومبت بتفتح', opened.hasIdea, opened.title);
check('بتقول صريح إن مفيش موديل متوصل', /مش متوصل/.test(opened.note), opened.note.slice(0, 40));

// 2. an Arabic idea becomes a structured prompt
const built = await page.evaluate(() => {
  const idea = document.getElementById('pb-idea');
  idea.value = 'كوب قهوة على طاولة خشب، إضاءة دافئة، ستايل فوتوغرافي، لون بني';
  document.getElementById('pb-build').click();
  return {
    out: document.getElementById('pb-out').value,
    parts: document.getElementById('pb-parts').textContent
  };
});
check('البرومبت فيه الموضوع', /coffee/i.test(built.out), built.out.slice(0, 60));
check('فيه إضاءة وكاميرا وستايل', /light/i.test(built.out) && /shot/i.test(built.out) && /photorealistic|50mm/i.test(built.out), '');
// The default design type is a feed post (4:5) since 0.57.0; the ratio still travels with the prompt.
check('فيه نيجاتيف برومبت ونسبة', /Negative prompt:/i.test(built.out) && /Aspect ratio: 4:5/.test(built.out), '');
check('اللون اتلقط من العربي', /brown/i.test(built.out), built.out.slice(0, 80));
check('الشرح العربي بيوضّح الأجزاء', /الموضوع|الستايل/.test(built.parts), built.parts.slice(0, 40));

// 3. same idea + same options = same prompt (explainable, not random)
const deterministic = await page.evaluate(() => {
  document.getElementById('pb-build').click();
  const a = document.getElementById('pb-out').value;
  document.getElementById('pb-build').click();
  const b = document.getElementById('pb-out').value;
  document.getElementById('pb-again').click();
  const c = document.getElementById('pb-out').value;
  return { same: a === b, different: a !== c };
});
check('نفس الفكرة بتدي نفس البرومبت', deterministic.same === true, '');
check('«نسخة تانية» بتدي تنويع مختلف', deterministic.different === true, '');

// 4. options change the result
const options = await page.evaluate(() => {
  document.querySelector('[data-opt-key="ratio"][data-opt-val="9:16"]').click();
  document.querySelector('[data-opt-key="style"][data-opt-val="flat"]').click();
  document.getElementById('pb-build').click();
  const out = document.getElementById('pb-out').value;
  return { out, ratio: /Aspect ratio: 9:16/.test(out), flat: /flat vector/i.test(out) };
});
check('النسبة والستايل بيتغيّروا في البرومبت', options.ratio && options.flat, options.out.slice(0, 60));

// 5. an empty idea is refused instead of producing junk
const empty = await page.evaluate(() => {
  document.getElementById('pb-idea').value = '';
  document.getElementById('pb-build').click();
  return { out: document.getElementById('pb-out').value, note: document.getElementById('pb-note').textContent };
});
check('فكرة فاضية بتترفض برسالة', empty.out === '' && /اكتب فكرة/.test(empty.note), empty.note.slice(0, 30));

// 6. an idea with no known noun still becomes a prompt (uses the words themselves)
const unknown = await page.evaluate(() => {
  document.getElementById('pb-idea').value = 'حاجة غريبة مجرد كلام';
  document.getElementById('pb-build').click();
  return { out: document.getElementById('pb-out').value };
});
check('فكرة مش معروفة بتطلع برومبت برضه', /حاجة غريبة/.test(unknown.out) && /Aspect ratio/.test(unknown.out), unknown.out.slice(0, 40));

// 7. the AI seam says honestly that nothing is connected
const seam = await page.evaluate(async () => {
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  const r = await AI.enhancePrompt('test');
  return { status: AI.status(), ok: r.ok, reason: r.reason };
});
check('مكان الـAI جاهز وبيرجع «مفيش موديل» صريح', seam.status.connected === false && seam.ok === false && seam.reason === 'noModel', seam.reason);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => {
  document.getElementById('pb-idea').value = 'كوب قهوة على طاولة خشب، إضاءة دافئة، ستايل فوتوغرافي';
  document.getElementById('pb-build').click();
});
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/900-prompt.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
