import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 10a E2E: real Web Push wiring — the panel, the subscription handshake and the
// queue call, with the browser APIs stubbed so the test can see exactly what is sent.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile115-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(900);

// the panel exists and tells the truth about state
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(500);
const panel = await page.evaluate(() => ({
  on: !!document.getElementById('st-push-on'),
  off: !!document.getElementById('st-push-off'),
  test: !!document.getElementById('st-push-test'),
  note: (document.getElementById('st-push-note') || {}).textContent || ''
}));
check('لوحة الإشعارات الحقيقية فيها تفعيل/إيقاف/اختبار', panel.on && panel.off && panel.test, panel.note.slice(0, 40));
check('وبتقول حالة الجهاز بصراحة', /الإذن|permission/i.test(panel.note), panel.note.slice(0, 60));

// stub the push APIs and watch the handshake
const handshake = await page.evaluate(async () => {
  const calls = [];
  const realFetch = window.fetch;
  window.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: opts && opts.body ? String(opts.body).slice(0, 300) : '', apikey: !!(opts && opts.headers && (opts.headers.apikey || opts.headers.apikey === '')) });
    return { ok: true, status: 200, json: async () => true, text: async () => 'true' };
  };
  const sub = { toJSON: () => ({ endpoint: 'https://push.example/device-1', keys: { p256dh: 'BExampleP256dhKey0000000000000000000000000000000000000000000000000000000', auth: 'authExample01' } }) };
  const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => sub } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
  window.PushManager = function PushManager() {};
  Object.defineProperty(window, 'Notification', { value: Object.assign(function Notification() {}, { permission: 'granted', requestPermission: async () => 'granted' }), configurable: true });
  const P = await import(new URL('js/engines/push-engine.js', location.href).href + '?t=' + Date.now());
  const st = P.pushState();
  const on = await P.enablePush();
  const q = await P.enqueueNotification({ title: 'اختبار', body: 'نص', tag: 't1' });
  window.fetch = realFetch;
  return { st, on, q, calls };
});
check('الحالة بتقول السيرفر متظبط', handshake.st.configured === true, JSON.stringify({ url: handshake.st.url }));
check('التفعيل بيرجع نجاح مع نقطة الاشتراك', handshake.on.ok === true && handshake.on.endpoint === 'https://push.example/device-1', JSON.stringify(handshake.on).slice(0, 80));
const subCall = handshake.calls.find((c) => c.url.includes('pixexls_subscribe'));
check('وبيبعت الاشتراك للدالة الصح', !!subCall && /p_endpoint/.test(subCall.body) && /p_token/.test(subCall.body), subCall ? subCall.url.split('/rpc/')[1] : 'none');
const tokenMatch = subCall ? /"p_token":"([a-f0-9]{32,64})"/.exec(subCall.body) : null;
check('ومعاه توكن جهاز حقيقي (مش فاضي)', !!tokenMatch, tokenMatch ? `token ${tokenMatch[1].slice(0, 6)}…` : 'missing');
check('والمفتاح العام (apikey) مبعوت مع الطلب', !!subCall && subCall.apikey, String(!!subCall && subCall.apikey));
const enqCall = handshake.calls.find((c) => c.url.includes('pixexls_enqueue'));
check('زرار الاختبار بيحط إشعار في طابور السيرفر', !!enqCall && /p_title/.test(enqCall.body), enqCall ? 'ok' : 'none');
check('الطابور رجع نجاح', handshake.q.ok === true, JSON.stringify(handshake.q));

// a browser without Web Push says so instead of pretending
const unsupported = await page.evaluate(async () => {
  const saved = window.PushManager;
  delete window.PushManager;
  const P = await import(new URL('js/engines/push-engine.js', location.href).href + '?t=' + Date.now() + 'b');
  const r = await P.enablePush();
  window.PushManager = saved;
  return r;
});
check('متصفح مش بيدعم Push بيقولها بصراحة', unsupported.ok === false && unsupported.reason === 'unsupported', JSON.stringify(unsupported));
await page.screenshot({ path: 'tests/shots/1220-push.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
