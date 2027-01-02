// «فيه نسخة جديدة»: the notice appears when a new worker is installed behind a live one, and its button
// takes the new version. The browser's service worker is stubbed (a real second build cannot be shipped
// mid-test), so what is measured is this app's own logic and its own notice — not a fake screen.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 3000));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const m = await import(new URL('js/engines/sw-update.js', location.href).href);
  const worker = { state: 'installing', listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } };
  const reg = { waiting: null, installing: worker, addEventListener() {}, removeEventListener() {} };
  // The page must already be controlled by a worker for a new one to be "waiting behind a live one".
  if (!navigator.serviceWorker.controller) {
    await new Promise((res) => { navigator.serviceWorker.ready.then(() => res()).catch(() => res()); });
    await w(1200);
  }
  const controlled = !!navigator.serviceWorker.controller;
  let announced = 0;
  m.watchUpdates(reg, () => { announced += 1; m.showUpdateNotice(() => { window.__applied = true; }); });
  worker.state = 'installed';
  (worker.listeners.statechange || []).forEach((f) => f());
  await w(300);
  const pill = document.getElementById('update-pill');
  const btn = document.getElementById('update-apply');
  const visible = !!pill && getComputedStyle(pill).display !== 'none' && pill.getBoundingClientRect().height > 2;
  const text = (pill?.textContent || '').trim();
  btn?.click();
  await w(200);
  return { controlled, announced, visible, text, applied: !!window.__applied, btnText: (btn?.textContent || '').trim() };
});
check('١ · الصفحة متحكَّم فيها بـservice worker', out.controlled === true);
check('٢ · النسخة الجديدة لما تخلص تنزيل بيطلع إعلان', out.announced >= 1, `${out.announced} إعلان`);
check('٣ · والإعلان ظاهر على الشاشة', out.visible === true, out.text.slice(0, 40));
check('٤ · وفيه زرار «حدّث»', /حدّث/.test(out.btnText), out.btnText);
check('٥ · والزرار بينفّذ التحديث', out.applied === true);
check('٦ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await p.screenshot({ path: '/downloads/update-pill.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
