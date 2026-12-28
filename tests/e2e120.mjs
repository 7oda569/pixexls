import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 11b E2E: "improve with the model" actually reaches a model when one is configured,
// through our server or a direct endpoint, and says exactly why when it cannot.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile120-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

// free mode: no model, honest refusal, prompt unchanged
const free = await page.evaluate(async () => {
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'free', endpoint: '', key: '' });
  const r = await A.enhancePrompt('فنجان قهوة على ترابيزة خشب');
  return { r, st: A.status() };
});
check('وضع مجاني: بيقول مفيش موديل ومابيغيّرش البرومبت', free.r.ok === false && free.r.reason === 'noModel' && free.r.text === 'فنجان قهوة على ترابيزة خشب', JSON.stringify(free.r));
check('وسطر الحالة بيقول إن التحسين بالقواعد', /قواعد/.test(free.st.note) && free.st.connected === false, free.st.note.slice(0, 40));

// proxy mode with a working server
const proxy = await page.evaluate(async () => {
  const seen = [];
  window.fetch = async (url, opts) => {
    seen.push({ url: String(url), body: String((opts && opts.body) || '') });
    return { ok: true, status: 200, json: async () => ({ ok: true, text: 'فنجان قهوة، إضاءة نافذة ناعمة، عدسة 50mm، خلفية خشب داكن، 4:5' }) };
  };
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'proxy', model: 'demo-model' });
  const r = await A.enhancePrompt('فنجان قهوة على ترابيزة خشب');
  return { r, seen, st: A.status() };
});
check('وضع السيرفر: التحسين بيروح للـEdge Function', /pixexls-ai$/.test(proxy.seen[0]?.url || ''), proxy.seen[0]?.url || '');
check('والبرومبت المحسّن بيرجع كنص', proxy.r.ok === true && /إضاءة نافذة/.test(proxy.r.text), String(proxy.r.text).slice(0, 40));
check('والرسالة للنموذج فيها قواعد التحسين', /إضاءة/.test(proxy.seen[0]?.body || '') && /negative|نيجاتيف/i.test(proxy.seen[0]?.body || ''), (proxy.seen[0]?.body || '').slice(0, 60));
check('وسطر الحالة بيقول إن التحسين على سيرفرنا', /سيرفر Pixexls/.test(proxy.st.note) && proxy.st.connected === true, proxy.st.note.slice(0, 40));

// proxy mode with no key on the server
const noKey = await page.evaluate(async () => {
  window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ ok: false, error: 'not-configured' }) });
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'proxy' });
  return A.enhancePrompt('فكرة');
});
check('السيرفر من غير مفتاح: سبب مختلف عن «مفيش موديل»', noKey.ok === false && noKey.reason === 'serverNotConfigured', JSON.stringify(noKey.reason));

// direct endpoint still works
const direct = await page.evaluate(async () => {
  const seen = [];
  window.fetch = async (url) => { seen.push(String(url)); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'نسخة من المزوّد المباشر' } }] }) }; };
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'openai', endpoint: 'https://api.example.com/v1', key: 'sk-x', model: 'm' });
  const r = await A.enhancePrompt('فكرة');
  return { r, seen };
});
check('الوضع المباشر لسه بيحسّن برضه', direct.r.ok === true && direct.r.text === 'نسخة من المزوّد المباشر' && /chat\/completions$/.test(direct.seen[0] || ''), direct.r.text || '');

// the panel button says the right thing for each case
await page.evaluate(async () => {
  window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ ok: false, error: 'not-configured' }) });
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'proxy' });
  window.__pixexls.ui.openSheet('prompt');
});
await wait(600);
await page.evaluate(() => {
  const idea = document.querySelector('#pb-idea');
  if (idea) { idea.value = 'بوست لقهوة مختصة'; idea.dispatchEvent(new Event('input', { bubbles: true })); }
  const build = document.querySelector('#pb-build');
  if (build) build.click();
});
await wait(400);
const built = await page.evaluate(() => !!document.querySelector('#pb-out') && document.querySelector('#pb-out').value.length > 0);
await page.evaluate(() => document.querySelector('#pb-ai')?.click());
await wait(700);
const note = await page.evaluate(() => (document.querySelector('#pb-note') || {}).textContent || '');
check('زرار «حسّنه بالـAI» بيقول إن السيرفر من غير مفتاح', built && /مفيش مفتاح/.test(note), note.slice(0, 70));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
