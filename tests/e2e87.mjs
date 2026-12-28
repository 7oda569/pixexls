import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8o E2E: AI panel — keyless image generation, rate-limit honesty, local key.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// a 1x1 png the stubbed generator returns, so the test is deterministic
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile87-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument((b64) => {
  window.__aiCalls = [];
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    window.__aiCalls.push(u);
    if (u.includes('image.pollinations.ai')) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return new Response(new Blob([bytes], { type: 'image/png' }), { status: 200 });
    }
    return realFetch(url, opts);
  };
}, PNG_1PX);
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the AI card in the side panel opens the real panel
const opened = await page.evaluate(() => {
  const btn = document.getElementById('ai-open');
  if (btn) btn.click();
  return { hasButton: !!btn, title: document.getElementById('sheet-title').textContent.trim(), hasGen: !!document.getElementById('ai-gen') };
});
check('كارت AI في الواجهة بيفتح لوحة حقيقية', opened.hasButton && opened.hasGen, opened.title);

// 2. generating builds the right request and shows the image
const gen = await page.evaluate(async () => {
  document.getElementById('ai-prompt').value = 'a red apple on a white table';
  document.getElementById('ai-gen').click();
  await new Promise((r) => setTimeout(r, 1200));
  return {
    calls: window.__aiCalls.slice(),
    note: document.getElementById('ai-note').textContent,
    img: !!document.querySelector('#ai-preview img'),
    addVisible: !document.getElementById('ai-add').hidden
  };
});
check('الطلب بيروح لـPollinations بالوصف', gen.calls.some((u) => u.includes('image.pollinations.ai/prompt/a%20red%20apple')), gen.calls[0]?.slice(0, 70) || 'no call');
check('الصورة بتظهر في اللوحة', gen.img === true && gen.addVisible === true, gen.note.slice(0, 40));

// 3. the image can be added to the document as a layer
const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  document.getElementById('ai-add').click();
  await new Promise((r) => setTimeout(r, 600));
  const layer = store.doc.layers[store.doc.layers.length - 1];
  const op = (layer?.ops || []).find((o) => o.type === 'image');
  return { before, after: store.doc.layers.length, isData: (op?.src || '').startsWith('data:image/png'), name: layer?.name };
});
check('«أضف للتصميم» بيحوّل الصورة لطبقة', added.after === added.before + 1 && added.isData, `${added.before} → ${added.after}`);

// 4. the 45-second limit is enforced before a second call goes out
const limited = await page.evaluate(async () => {
  const before = window.__aiCalls.length;
  document.getElementById('ai-gen').click();
  await new Promise((r) => setTimeout(r, 700));
  return { extraCalls: window.__aiCalls.length - before, note: document.getElementById('ai-note').textContent };
});
check('الحد المجاني بيوقف النداء التاني ويقول استنى كام ثانية', limited.extraCalls === 0 && /استنى|Wait/.test(limited.note), limited.note.slice(0, 45));

// 5. the key is optional, saved locally, and never in the page source
const keyFlow = await page.evaluate(async () => {
  document.getElementById('ai-key').value = 'sk-test-123';
  document.getElementById('ai-endpoint').value = 'https://api.example.com/v1';
  document.getElementById('ai-save').click();
  await new Promise((r) => setTimeout(r, 200));
  const stored = JSON.parse(localStorage.getItem('pixexls.ai.v1') || '{}');
  const html = document.documentElement.outerHTML;
  document.getElementById('ai-clear').click();
  const afterClear = JSON.parse(localStorage.getItem('pixexls.ai.v1') || '{}');
  return { storedKey: stored.key, endpoint: stored.endpoint, inHtml: html.includes('sk-test-123'), afterClear: afterClear.key };
});
check('المفتاح بيتحفظ على الجهاز بس', keyFlow.storedKey === 'sk-test-123' && keyFlow.endpoint === 'https://api.example.com/v1', keyFlow.endpoint);
check('المفتاح مش مكتوب في صفحة الموقع', keyFlow.inHtml === false, '');
check('زر «امسح المفتاح» بيمسحه فعلًا', keyFlow.afterClear === '', String(keyFlow.afterClear));

// 6. a failed generation says why instead of pretending
const failure = await page.evaluate(async () => {
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  const r = await AI.generateImage('');
  return { ok: r.ok, reason: r.reason };
});
check('وصف فاضي بيترفض برسالة', failure.ok === false && failure.reason === 'emptyPrompt', failure.reason);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => window.__pixexls.ui.openSheet('ai'));
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/930-ai.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
