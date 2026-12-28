import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 10b E2E: background sync — a save that cannot reach storage waits in a queue and
// goes out when the worker (or the online event) says the connection is back.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile116-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(900);

// a save that fails queues itself and asks for a background sync
const queued = await page.evaluate(async () => {
  const { store, ui } = window.__pixexls;
  const P = await import(new URL('js/engines/push-engine.js', location.href).href);
  const realSave = store.saveProject.bind(store);
  let syncAsked = 0;
  const reg = { sync: { register: async () => { syncAsked += 1; } } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
  store.saveProject = async () => { throw new Error('offline'); };
  await ui.saveNow();
  const after = P.readQueue().length;
  store.saveProject = realSave;
  return { after, syncAsked, toast: document.getElementById('toast').textContent };
});
check('حفظ بيفشل بيتحط في الطابور', queued.after === 1, String(queued.after));
check('وبيطلب Background Sync من المتصفح', queued.syncAsked >= 1, String(queued.syncAsked));
check('وبيقول للمستخدم إنه في الطابور', /الطابور|queued/i.test(queued.toast), queued.toast.slice(0, 40));

// the worker's sync event arrives: the queue flushes and empties
const flushed = await page.evaluate(async () => {
  const { ui } = window.__pixexls;
  const P = await import(new URL('js/engines/push-engine.js', location.href).href);
  const before = P.readQueue().length;
  window.dispatchEvent(new CustomEvent('pixexls:flush-queue'));
  await new Promise((r) => setTimeout(r, 900));
  return { before, after: P.readQueue().length, toast: document.getElementById('toast').textContent };
});
check('لما النت يرجع الطابور بيتفرّغ', flushed.before === 1 && flushed.after === 0, `${flushed.before} → ${flushed.after}`);
check('وبيقول إن الحفظ عدّى', /اتحفظ|went through/i.test(flushed.toast), flushed.toast.slice(0, 40));

// a flush with an empty queue is a no-op, not an error
const empty = await page.evaluate(async () => {
  const { ui } = window.__pixexls;
  const r = await ui.flushSaveQueue();
  return r;
});
check('تفريغ طابور فاضي مش غلطة', empty.ok === true && empty.flushed === 0, JSON.stringify(empty));
await page.screenshot({ path: 'tests/shots/1230-sync.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
