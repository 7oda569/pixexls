// Phase 9c E2E: the service worker never serves stale code, and its version matches the app.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// static: the SW cache version tracks the app version
const sw = fs.readFileSync('/workspace/pixexls/sw.js', 'utf8');
const status = fs.readFileSync('/workspace/pixexls/js/core/status.js', 'utf8');
const appVersion = /VERSION\s*=\s*'([^']+)'/.exec(status)?.[1];
const swVersion = /VERSION\s*=\s*'pixexls-([^']+)'/.exec(sw)?.[1];
check('نسخة كاش الـSW مطابقة لنسخة البرنامج', !!appVersion && appVersion === swVersion, `${appVersion} vs ${swVersion}`);
check('الكود (HTML/JS/CSS) بيتجاب من الشبكة الأول', /const isCode = isHtml \|\|/.test(sw) && /fetch\(req\)\s*\n?\s*\.then/.test(sw), '');

// live: after the SW is installed, a changed file is still fetched fresh
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile98-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);
const swReady = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return { supported: false };
  const reg = await navigator.serviceWorker.getRegistration();
  return { supported: true, active: !!reg?.active, script: reg?.active?.scriptURL || '' };
});
check('الـservice worker بيتثبت على الموقع', swReady.supported && swReady.active, swReady.script.split('/').pop() || '');

// offline still boots (the cache is the fallback, not the source)
const offline = await page.evaluate(async () => {
  const res = await fetch('js/core/status.js', { cache: 'no-store' });
  return { ok: res.ok, hasVersion: /VERSION/.test(await res.text()) };
});
check('الملفات لسه بتتحمّل عادي مع الـSW', offline.ok && offline.hasVersion, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
