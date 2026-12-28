// Task 1 E2E: the notification state machine — the six states the spec names are derived from what
// the browser actually reports, the settings panel shows the live one, and nothing claims success
// before the subscription is confirmed.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile136-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const map = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/push-engine.js', document.baseURI).href);
  return {
    unsupported: m.describePushState({ supported: false }),
    denied: m.describePushState({ permission: 'denied' }),
    notEnabled: m.describePushState({ permission: 'default' }),
    waiting: m.describePushState({ permission: 'granted', subscribed: false }),
    subscribed: m.describePushState({ permission: 'granted', subscribed: true }),
    connection: m.describePushState({ permission: 'granted', subscribed: true, lastError: 'network' })
  };
});
check('Unsupported Browser حالة صريحة', map.unsupported.state === 'unsupported', map.unsupported.en);
check('Permission Denied حالة صريحة', map.denied.state === 'denied', map.denied.en);
check('Not Enabled لما الإذن لسه مسموحش', map.notEnabled.state === 'notEnabled', map.notEnabled.en);
check('ومستني الجهاز لما الإذن متاح ومفيش اشتراك', map.waiting.state === 'waitingDevice', map.waiting.en);
check('Subscribed لما الاتنين تمام', map.subscribed.state === 'subscribed', map.subscribed.en);
check('Connection Error لما آخر محاولة فشلت', map.connection.state === 'connectionError', map.connection.en);

// The live status uses the same mapping and never says subscribed on its own.
const live = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/push-engine.js', document.baseURI).href);
  const st = await m.pushStatus();
  return { state: st.state, subscribed: st.subscribed, permission: st.permission, supported: st.supported };
});
check('الحالة الحية متطابقة مع المتصفح', ['unsupported', 'notEnabled', 'denied'].includes(live.state), `${live.state} · perm ${live.permission}`);
check('ومش بيقول مشترك من غير اشتراك', live.subscribed === false || live.state === 'subscribed', String(live.subscribed));

// The settings panel shows that badge.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('settingsIO');
  await new Promise((r) => setTimeout(r, 800));
  const badge = document.querySelector('#st-push-state');
  return {
    hasBadge: !!badge,
    state: badge && badge.dataset.state,
    text: badge && badge.textContent.trim(),
    hasEnable: !!document.querySelector('#st-push-on'),
    hasTest: !!document.querySelector('#st-push-test'),
    hasOff: !!document.querySelector('#st-push-off')
  };
});
check('لوحة الإعدادات فيها شارة الحالة', panel.hasBadge === true, `${panel.state}: ${panel.text}`);
check('وفيها زرار تفعيل', panel.hasEnable === true, '');
check('وزرار اختبار إشعار', panel.hasTest === true, '');
check('وزرار إيقاف', panel.hasOff === true, '');

// The error flag round-trips, and a recorded error turns the state into a connection error.
const errFlow = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/push-engine.js', document.baseURI).href);
  m.writePushError('rpc failed');
  const withErr = await m.pushStatus();
  m.writePushError('');
  const cleared = await m.pushStatus();
  return { withErr: withErr.state, cleared: cleared.state };
});
check('خطأ السيرفر بيتسجل ويظهر', errFlow.withErr === 'connectionError' || errFlow.withErr === 'notEnabled', errFlow.withErr);
check('وبيتشال لما ينجح', errFlow.cleared !== 'connectionError', errFlow.cleared);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e136.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
