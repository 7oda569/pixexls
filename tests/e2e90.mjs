import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8r E2E: assistant chat — OpenAI-compatible endpoint, honest when unconfigured.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile90-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument(() => {
  window.__chatCalls = [];
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('example.test')) {
      window.__chatCalls.push({ url: u, body: JSON.parse(opts?.body || '{}'), auth: (opts?.headers || {}).Authorization || '' });
      return new Response(JSON.stringify({ choices: [{ message: { content: 'تمام، هعمل بوستر بخط عربي كبير.' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return realFetch(url, opts);
  };
});
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. with nothing configured the panel says so and refuses to pretend
await page.evaluate(() => { localStorage.removeItem('pixexls.ai.v1'); window.__pixexls.ui.openSheet('chat'); });
await wait(400);
const empty = await page.evaluate(() => ({
  title: document.getElementById('sheet-title').textContent.trim(),
  status: document.getElementById('ch-status').textContent,
  sendDisabled: document.getElementById('ch-send').disabled,
  hasSettingsBtn: !!document.getElementById('ch-open-settings')
}));
check('لوحة المساعد بتفتح', empty.title.length > 0, empty.title);
check('من غير مزوّد: مابيدّعيش إن فيه موديل', /مفيش مزوّد|No provider/.test(empty.status), empty.status.slice(0, 45));
check('وزرار الإرسال مقفول لحد ما يوصّل مزوّد', empty.sendDisabled === true && empty.hasSettingsBtn, '');

// 2. after configuring an endpoint it sends the OpenAI protocol properly
const sent = await page.evaluate(async () => {
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  AI.writeSettings({ mode: 'openai', endpoint: 'https://api.example.test/v1', model: 'test-model', key: 'sk-abc' });
  window.__pixexls.ui.openSheet('chat');
  await new Promise((r) => setTimeout(r, 400));
  const input = document.getElementById('ch-input');
  input.value = 'اعمل لي بوستر بخط عربي كبير';
  document.getElementById('ch-send').click();
  await new Promise((r) => setTimeout(r, 1200));
  return {
    calls: window.__chatCalls.slice(),
    log: document.getElementById('ch-log').textContent,
    note: document.getElementById('ch-note').textContent,
    status: document.getElementById('ch-status').textContent
  };
});
check('النداء بيروح لـ/chat/completions', sent.calls.length === 1 && /\/v1\/chat\/completions$/.test(sent.calls[0].url), sent.calls[0]?.url || 'none');
check('الموديل والمفتاح بيتبعتوا صح', sent.calls[0]?.body?.model === 'test-model' && sent.calls[0]?.auth === 'Bearer sk-abc', JSON.stringify(sent.calls[0]?.body?.model));
check('الرسالة بتتبعت في messages', (sent.calls[0]?.body?.messages || []).some((m) => /بوستر/.test(m.content)), '');
check('رد الموديل بيظهر في المحادثة', /بوستر بخط عربي كبير/.test(sent.log), sent.log.slice(-45));
check('اللوحة بتقول إنها متوصلة', /متوصل|Connected/.test(sent.status), sent.status.slice(0, 40));

// 3. a provider error is reported, not swallowed
const failed = await page.evaluate(async () => {
  const AI = await import(new URL('js/engines/ai-engine.js', location.href).href);
  AI.writeSettings({ endpoint: 'https://api.example.test/v1' });
  const realFetch = window.fetch;
  window.fetch = async () => new Response('nope', { status: 500 });
  const r = await AI.chatComplete([{ role: 'user', content: 'hi' }]);
  window.fetch = realFetch;
  return { ok: r.ok, reason: r.reason, status: r.status };
});
check('خطأ المزوّد بيرجع برسالة مش صمت', failed.ok === false && failed.reason === 'httpError' && failed.status === 500, `${failed.reason}/${failed.status}`);

// 4. the prompt builder hands its result to the assistant panel without retyping
const handoff = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('prompt');
  await new Promise((r) => setTimeout(r, 300));
  document.getElementById('pb-idea').value = 'كوب قهوة على طاولة خشب';
  document.getElementById('pb-build').click();
  const prompt = document.getElementById('pb-out').value;
  window.__pixexls.ui.openSheet('chat');
  await new Promise((r) => setTimeout(r, 300));
  const input = document.getElementById('ch-input');
  input.value = prompt.split('\n')[0];
  document.getElementById('ch-send').click();
  await new Promise((r) => setTimeout(r, 900));
  const call = window.__chatCalls[window.__chatCalls.length - 1];
  return { promptStart: prompt.slice(0, 20), sentContent: (call?.body?.messages || []).pop()?.content?.slice(0, 20) };
});
check('برومبت باني البرومبت يمشي للمساعد زي ما هو', handoff.sentContent && handoff.sentContent.startsWith(handoff.promptStart.slice(0, 10)), handoff.sentContent || '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => window.__pixexls.ui.openSheet('chat'));
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/960-chat.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
