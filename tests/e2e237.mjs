// Failure states + update notice (req. 345 / 407): a crash says something useful, and a new version
// announces itself instead of appearing silently.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => { const m = String(e).slice(0, 200); if (!/rejected|boom/.test(m)) errors.push(m); });
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// The app is still usable: a layer can be added while the error bar is up.
const crash = await page.evaluate(async () => {
  const before = document.querySelector('#health-bar')?.hidden ?? true; // lazily created: no element means nothing shown
  window.dispatchEvent(new ErrorEvent('error', { message: 'boom from test', error: new Error('boom from test') }));
  await new Promise((r) => setTimeout(r, 200));
  const el = document.querySelector('#health-bar');
  const rect = el.getBoundingClientRect();
  return { before, hidden: el.hidden, kind: el.dataset.kind, text: el.querySelector('.hb-text')?.textContent || '', action: el.querySelector('#hb-action')?.textContent || '', height: Math.round(rect.height), vh: innerHeight };
});
check('البيّان مخفي قبل أي خطأ', crash.before === true, '');
check('خطأ غير متوقع بيطلع بار واضح (مش شاشة بيضا)', crash.hidden === false && crash.kind === 'error' && /شغلك محفوظ/.test(crash.text), crash.text);
check('البار صغير ومش مغطّي الشغل', crash.height > 0 && crash.height < 80, `${crash.height}px من ${crash.vh}px`);

const repeat = await page.evaluate(async () => {
  const count = document.querySelectorAll('#health-bar').length;
  window.dispatchEvent(new ErrorEvent('error', { message: 'boom 2', error: new Error('boom 2') }));
  window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.reject(new Error('rejected')), reason: new Error('rejected') }));
  await new Promise((r) => setTimeout(r, 200));
  const el = document.querySelector('#health-bar');
  const seen = (await import(new URL('js/engines/app-health.js', document.baseURI).href)).errorsSeen();
  return { bars: document.querySelectorAll('#health-bar').length, count, stillShown: el.hidden === false, seen: seen.length };
});
check('أخطاء متكررة مش بتكوّم بارات', repeat.bars === 1 && repeat.stillShown === true, `${repeat.bars} بار · ${repeat.seen} خطأ متسجل`);

const workAfterError = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const l = store.addLayer('shape', { name: 'بعد الخطأ', shape: 'rect' });
  store.updateLayer(l.id, { x: 30, y: 30, w: 200, h: 120, fill: '#4FD1C5' }, { label: 'after-error', coalesce: false });
  document.querySelector('#hb-close').click();
  await new Promise((r) => setTimeout(r, 150));
  return { layers: store.doc.layers.length, hidden: document.querySelector('#health-bar').hidden };
});
check('التطبيق لسه شغال بعد الخطأ، والإغلاق بيرجّع الشاشة', workAfterError.layers > 0 && workAfterError.hidden === true, `طبقات ${workAfterError.layers}`);

// A new version: the bar offers the update and the action is wired to the waiting worker.
const update = await page.evaluate(async () => {
  const health = await import(new URL('js/engines/app-health.js', document.baseURI).href);
  let applied = 0;
  health.showUpdate({ onApply: () => { applied += 1; } });
  await new Promise((r) => setTimeout(r, 150));
  const el = document.querySelector('#health-bar');
  const before = { kind: el.dataset.kind, text: el.querySelector('.hb-text')?.textContent || '', action: el.querySelector('#hb-action')?.textContent || '' };
  el.querySelector('#hb-action').click();
  await new Promise((r) => setTimeout(r, 150));
  return { before, applied, hiddenAfter: document.querySelector('#health-bar').hidden };
});
check('نسخة جديدة بتعلن عن نفسها بزرار تحديث', update.before.kind === 'update' && /نسخة جديدة/.test(update.before.text) && /حدّث/.test(update.before.action), update.before.text);
check('الزرار بينفّذ التحديث ويقفل البار', update.applied === 1 && update.hiddenAfter === true, `applied=${update.applied}`);

// applyUpdate talks to the waiting worker, with a reload fallback that is measurable.
const applied = await page.evaluate(async () => {
  const health = await import(new URL('js/engines/app-health.js', document.baseURI).href);
  let posted = null;
  let reloaded = 0;
  const reg = { waiting: { postMessage: (m) => { posted = m; } } };
  health.applyUpdate(reg, { reload: () => { reloaded += 1; } });
  await new Promise((r) => setTimeout(r, 1800));
  return { posted, reloaded };
});
check('applyUpdate بيسلّم للـworker ويحمّل لو مفيش استجابة', applied.posted?.type === 'SKIP_WAITING' && applied.reloaded >= 1, JSON.stringify(applied));

await page.screenshot({ path: '/tmp/e2e237-health.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
