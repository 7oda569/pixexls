import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9g E2E: local browser notifications — opt-in, only when useful, wired to real jobs.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile102-')) });
await browser.defaultBrowserContext().overridePermissions(BASE, ['notifications']);
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. permission is really granted, but nothing fires until the user turns it on
const state = await page.evaluate(async () => {
  const N = await import(new URL('js/engines/notify-engine.js', location.href).href);
  N.setEnabled(false);
  return { supported: N.supported(), permission: N.permission(), enabled: N.enabled(), offResult: N.notify('x', 'y', { force: true }) };
});
check('المتصفح بيدعم الإشعارات والصلاحية ممنوحة', state.supported && state.permission === 'granted', state.permission);
check('مقفولة افتراضيًا — مفيش إشعار من غير ما تفعّلها', state.offResult.sent === false && state.offResult.reason === 'off', state.offResult.reason);

// 2. when on: silent while the tab is in front, speaks when hidden
const behavior = await page.evaluate(async () => {
  const N = await import(new URL('js/engines/notify-engine.js', location.href).href);
  N.setEnabled(true);
  const sent = [];
  const Real = window.Notification;
  window.Notification = function (title, opts) { sent.push({ title, body: (opts || {}).body, tag: (opts || {}).tag }); return { close() {}, onclick: null }; };
  window.Notification.permission = 'granted';
  const visible = N.notify('جاهز', 'body', { force: false });
  const forced = N.notify('جاهز', 'body', { force: true, tag: 'export-mp4' });
  window.Notification = Real;
  return { visible, forced, sent, visState: document.visibilityState };
});
check('التطبيق في المقدمة: مفيش إشعار', behavior.visible.sent === false && behavior.visState === 'visible', behavior.visible.reason);
check('لما يستدعيها شغل خلص: بيطلع إشعار حقيقي', behavior.forced.sent === true && behavior.sent.length === 1, JSON.stringify(behavior.sent));
check('الإشعار فيه العنوان والتفاصيل', behavior.sent[0]?.title === 'جاهز' && behavior.sent[0]?.body === 'body' && behavior.sent[0]?.tag === 'export-mp4', JSON.stringify(behavior.sent[0]));

// 3. the real export and AI paths call it — the wiring, not just the engine
const wired = await page.evaluate(async () => {
  const src = await (await fetch(new URL('js/ui/shell.js', location.href).href, { cache: 'no-store' })).text();
  const aiSrc = await (await fetch(new URL('js/ui/sheets/ai-sheet.js', location.href).href, { cache: 'no-store' })).text();
  return {
    exports: (src.match(/notify\(/g) || []).length,
    mp4: /export-mp4/.test(src), gif: /export-gif/.test(src), webm: /export-webm/.test(src),
    ai: /ai-image/.test(aiSrc)
  };
});
check('التصدير الثلاثة بينبّهوا (WebM/GIF/MP4)', wired.exports >= 3 && wired.mp4 && wired.gif && wired.webm, `notify ${wired.exports}`);
check('توليد صورة AI بينبّه كمان', wired.ai === true, '');

// 4. the panel: two buttons and an honest state line
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(450);
const sheet = await page.evaluate(() => ({
  on: !!document.getElementById('st-notify-on'),
  off: !!document.getElementById('st-notify-off'),
  note: (document.getElementById('st-notify-note') || {}).textContent || ''
}));
check('اللوحة فيها تفعيل/إقفال', sheet.on && sheet.off, sheet.note.trim());
await page.click('#st-notify-off');
await wait(250);
const offState = await page.evaluate(() => ({ note: document.getElementById('st-notify-note').textContent, enabled: JSON.parse(localStorage.getItem('pixexls.notify.v1') || 'false') }));
check('زرار الإقفال بيقفلها فعلًا', offState.enabled === false, offState.note.trim());
await page.click('#st-notify-on');
await wait(350);
const onState = await page.evaluate(() => ({ note: document.getElementById('st-notify-note').textContent, enabled: JSON.parse(localStorage.getItem('pixexls.notify.v1') || 'false') }));
check('وزرار التفعيل بيفعّلها بالصلاحية الممنوحة', onState.enabled === true, onState.note.trim());
await page.screenshot({ path: 'tests/shots/1070-notify.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
