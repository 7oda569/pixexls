import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 10c E2E: the permission prompt that never answers. The browser keeps
// Notification.requestPermission() pending while its prompt is on screen, and in some shells it
// never settles — the panel must not sit on "asking for permission…" for ever, and every failure
// has to be said in words instead of the engine's internal code.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile117-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

// a prompt that never answers stops waiting and says so
const stalled = await page.evaluate(async () => {
  Object.defineProperty(window, 'Notification', {
    value: Object.assign(function Notification() {}, { permission: 'default', requestPermission: () => new Promise(() => {}) }),
    configurable: true
  });
  const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => null } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
  window.PushManager = function PushManager() {};
  const P = await import(new URL('js/engines/push-engine.js', location.href).href + '?t=' + Date.now());
  const t0 = performance.now();
  const r = await P.enablePush({ permissionTimeoutMs: 150 });
  return { r, ms: Math.round(performance.now() - t0) };
});
check('نافذة إذن مابتردّش: التفعيل بيبطّل يستنى ويرجّع سبب صريح', stalled.r.ok === false && stalled.r.reason === 'permissionTimeout', JSON.stringify(stalled.r));
check('وبيستنى الحد اللي اتحدد مش أكتر (أقل من ٢ ثانية)', stalled.ms < 2000, `${stalled.ms}ms`);

// a prompt the user dismisses
const dismissed = await page.evaluate(async () => {
  Object.defineProperty(window, 'Notification', {
    value: Object.assign(function Notification() {}, { permission: 'default', requestPermission: async () => 'default' }),
    configurable: true
  });
  const P = await import(new URL('js/engines/push-engine.js', location.href).href + '?t=' + Date.now());
  return P.enablePush();
});
check('المستخدم ساب النافذة من غير ما يسمح: سبب مفهوم', dismissed.ok === false && dismissed.reason === 'notGranted', JSON.stringify(dismissed));

// granted still works end to end (regression for the ordinary path)
const granted = await page.evaluate(async () => {
  const calls = [];
  window.fetch = async (url, opts) => { calls.push(String(url)); return { ok: true, status: 200, json: async () => true, text: async () => 'true' }; };
  Object.defineProperty(window, 'Notification', { value: Object.assign(function Notification() {}, { permission: 'granted', requestPermission: async () => 'granted' }), configurable: true });
  const sub = { toJSON: () => ({ endpoint: 'https://push.example/device-117', keys: { p256dh: 'BExample117', auth: 'auth117' } }) };
  const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => sub } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
  const P = await import(new URL('js/engines/push-engine.js', location.href).href + '?t=' + Date.now());
  const r = await P.enablePush();
  return { r, calls };
});
check('الإذن الممنوح: الاشتراك بيتسجل زي الأول', granted.r.ok === true && granted.calls.some((u) => u.includes('pixexls_subscribe')), JSON.stringify(granted.r));

// the words the panel shows
const words = await page.evaluate(async () => {
  const S = await import(new URL('js/ui/sheets/settings-sheet.js', location.href).href + '?t=' + Date.now());
  return {
    timeoutAr: S.pushReasonText('permissionTimeout', true),
    deniedEn: S.pushReasonText('denied', false),
    http: S.pushReasonText('http429', true),
    unknown: S.pushReasonText('weirdCode', true)
  };
});
check('سبب «النافذة ماردّتش» بيتقال بالعربي مش بالكود', words.timeoutAr.includes('نافذة') && !words.timeoutAr.includes('permissionTimeout'), words.timeoutAr);
check('سبب الرفض بالإنجليزي مفهوم', /blocked in the browser/i.test(words.deniedEn), words.deniedEn);
check('رد السيرفر بيتقال بالرقم', words.http.includes('429'), words.http);
check('سبب مش معروف بيتقال بالكود في قوسين بدل ما يتخبى', words.unknown.includes('weirdCode'), words.unknown);

// the panel itself, through the real button, with permission blocked
await page.evaluate(() => {
  Object.defineProperty(window, 'Notification', { value: Object.assign(function Notification() {}, { permission: 'denied', requestPermission: async () => 'denied' }), configurable: true });
  window.__pixexls.ui.openSheet('settingsIO');
});
await wait(600);
await page.click('#st-push-on');
await wait(700);
const note = await page.evaluate(() => (document.getElementById('st-push-note') || {}).textContent || '');
check('اللوحة بتقول سبب الفشل بكلام مفهوم من غير كود', /الإذن مرفوض/.test(note) && !/denied\b/.test(note), note.slice(0, 80));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
