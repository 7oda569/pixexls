// req. 407 — a new version has to be able to take over. The page posted {type:'SKIP_WAITING'} while the
// worker only listened for 'pixexls:skip-waiting', so the button reloaded into the same old version.
// This test talks to the real service worker: the message the app sends must be answered by it.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1280, height: 860 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const reg = await p.evaluate(async () => {
  if (!navigator.serviceWorker) return { ok: false };
  const r = await navigator.serviceWorker.ready;
  return { ok: true, active: !!r.active, scope: r.scope };
});
check('the service worker is active', reg.ok && reg.active, reg.scope || 'no worker');

// Ask the worker itself: send a message on a port and wait for its answer.
const ask = (type) => p.evaluate(async (type) => {
  const reg = await navigator.serviceWorker.ready;
  const target = navigator.serviceWorker.controller || reg.active;
  if (!target) return { err: 'noTarget' };
  const ch = new MessageChannel();
  const got = new Promise((resolve) => { ch.port1.onmessage = (e) => resolve(e.data); setTimeout(() => resolve({ timeout: true }), 1500); });
  target.postMessage({ type }, [ch.port2]);
  return await got;
}, type);

const shared = await p.evaluate(async () => (await import(new URL('js/core/sw-messages.js', location.href).href)).SKIP_WAITING);
check('the app and the worker share one skip-waiting name', shared === 'pixexls:skip-waiting', shared);

const a1 = await ask(shared);
check('the worker answers the name the app sends', a1 && a1.ok === true && a1.skip === true, JSON.stringify(a1));

const a2 = await ask('SKIP_WAITING');
check('the old name still works', a2 && a2.skip === true, JSON.stringify(a2));

const a3 = await ask('pixexls:something-else');
check('an unrelated message is not treated as an update', a3 && a3.ok === true && a3.skip === false, JSON.stringify(a3));

// The update bar: a real click on its button runs the action and then closes the bar.
const bar = await p.evaluate(async () => {
  const m = await import(new URL('js/engines/app-health.js', location.href).href);
  window.__applied = 0;
  m.showUpdate({ onApply: () => { window.__applied += 1; } });
  const el = document.getElementById('update-bar') || document.querySelector('[data-kind="update"]');
  if (!el) return { found: false };
  const btn = el.querySelector('#hb-action');
  const label = btn ? btn.textContent : null;
  if (btn) btn.click();
  await new Promise((r) => setTimeout(r, 200));
  return { found: true, label, applied: window.__applied, hiddenAfter: (document.getElementById('update-bar') || el).hidden };
});
check('the update bar offers a button', bar.found && !!bar.label, bar.label || 'no bar');
check('clicking it applies the update', bar.applied === 1, `applied ${bar.applied}`);
check('and the bar gets out of the way', bar.hiddenAfter === true);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
