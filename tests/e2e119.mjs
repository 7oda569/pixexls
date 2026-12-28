import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 11a E2E: the AI proxy seam. In proxy mode the browser must never hold the model key:
// it sends its device token, the Edge Function keeps the key in Supabase Secrets. The panel has
// to say plainly whether the server has a key, and the two older modes must keep working.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile119-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

// the panel offers the server mode
await page.evaluate(() => window.__pixexls.ui.openSheet('ai'));
await wait(500);
const panel = await page.evaluate(() => ({
  option: !!document.querySelector('#ai-mode option[value="proxy"]'),
  ask: !!document.getElementById('ai-server-check'),
  note: (document.getElementById('ai-server-note') || {}).textContent || ''
}));
check('اللوحة فيها وضع «سيرفر Pixexls» وزرار يسأل السيرفر', panel.option && panel.ask, panel.note.slice(0, 50));

// the status line tells the truth both ways
const statusOk = await page.evaluate(async () => {
  window.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, configured: true, provider: 'api.example.com', model: 'demo-model', limitPerHour: 30 }) });
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  const st = await A.serverStatus();
  document.getElementById('ai-server-check').click();
  await new Promise((r) => setTimeout(r, 250));
  return { st, note: document.getElementById('ai-server-note').textContent };
});
check('السيرفر بيرد إن المفتاح متظبط والموديل والمزوّد', statusOk.st.ok && statusOk.st.configured === true && statusOk.st.model === 'demo-model', JSON.stringify(statusOk.st));
check('وسطر الحالة بيقول الكلام ده للمستخدم', /المفتاح متظبط/.test(statusOk.note) && /demo-model/.test(statusOk.note), statusOk.note.slice(0, 70));

const statusNoKey = await page.evaluate(async () => {
  window.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, configured: false, provider: '', model: 'default', limitPerHour: 30 }) });
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  const st = await A.serverStatus();
  document.getElementById('ai-server-check').click();
  await new Promise((r) => setTimeout(r, 250));
  return { st, note: document.getElementById('ai-server-note').textContent };
});
check('لو مفيش مفتاح على السيرفر، السطر بيقول لازم AI_API_KEY', statusNoKey.st.configured === false && /AI_API_KEY/.test(statusNoKey.note), statusNoKey.note.slice(0, 80));

// proxy chat: device token goes up, no key goes anywhere
const proxyCall = await page.evaluate(async () => {
  const seen = [];
  window.fetch = async (url, opts) => {
    seen.push({ url: String(url), body: opts && opts.body ? String(opts.body) : '', auth: (opts && opts.headers && (opts.headers.authorization || opts.headers.Authorization)) || '', apikey: (opts && opts.headers && opts.headers.apikey) || '' });
    return { ok: true, status: 200, json: async () => ({ ok: true, text: 'برومبت محسّن', model: 'demo-model' }) };
  };
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'proxy', key: '', model: 'demo-model' });
  const r = await A.chatComplete([{ role: 'user', content: 'حسّن البرومبت' }]);
  return { r, seen };
});
const sent = proxyCall.seen[0] || {};
const body = sent.body || '';
check('وضع السيرفر: النداء رايح للـEdge Function مش لمزوّد', /\/functions\/v1\/pixexls-ai$/.test(sent.url || ''), sent.url || '');
check('ومعاه توكن الجهاز مش مفتاح', /device_token/.test(body) && !/"(api_?key|key)"\s*:/.test(body), body.slice(0, 90));
check('والرد بيوصل كنص جاهز', proxyCall.r.ok === true && proxyCall.r.text === 'برومبت محسّن', JSON.stringify(proxyCall.r));

// server answers for a missing key and for the hourly budget
const errs = await page.evaluate(async () => {
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'proxy' });
  window.fetch = async () => ({ ok: false, status: 503, json: async () => ({ ok: false, error: 'not-configured' }) });
  const noKey = await A.chatComplete([{ role: 'user', content: 'x' }]);
  window.fetch = async () => ({ ok: false, status: 429, json: async () => ({ ok: false, error: 'quota' }) });
  const quota = await A.chatComplete([{ role: 'user', content: 'x' }]);
  return { noKey, quota };
});
check('السيرفر من غير مفتاح: سبب مفهوم مش تعليق', errs.noKey.ok === false && errs.noKey.reason === 'serverNotConfigured', JSON.stringify(errs.noKey));
check('تعدّي الحد: بيقول quota', errs.quota.ok === false && errs.quota.reason === 'quota', JSON.stringify(errs.quota));

// the older direct mode still works untouched
const direct = await page.evaluate(async () => {
  const seen = [];
  window.fetch = async (url, opts) => { seen.push({ url: String(url), auth: (opts && opts.headers && opts.headers.Authorization) || '' }); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'من المزوّد المباشر' } }] }) }; };
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  A.writeSettings({ mode: 'openai', endpoint: 'https://api.example.com/v1', key: 'sk-local', model: 'm1' });
  const r = await A.chatComplete([{ role: 'user', content: 'x' }]);
  return { r, seen };
});
check('الوضع المباشر القديم لسه شغال زي ما هو', direct.r.ok === true && /chat\/completions$/.test(direct.seen[0].url) && direct.r.text === 'من المزوّد المباشر', JSON.stringify(direct.r));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
