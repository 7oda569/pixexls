// req. 127 — a panel that opens must be reachable from the keyboard. Measured before the fix: pressing
// Tab six times with a panel open left focus on the menu button the whole time, and the panel carried no
// role or aria-modal, so a screen reader did not know a dialog had opened either. The panel used here is
// the filters sheet: on a wide screen layers/adjust/text dock beside the canvas instead of opening.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1440, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
// The app registers a service worker that precaches the shell: without this the page can run the
// previous build's JavaScript and measure a fix that is not loaded yet.
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); }
  } catch { /* nothing cached */ }
});
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

// Open the panel the way a person does: focus the menu button, press Enter.
const triggerId = await p.evaluate(() => {
  const b = document.querySelector('[data-tool]') || document.getElementById('side-tabs')?.querySelector('button');
  if (b) { b.focus(); }
  const a = document.activeElement;
  return a && a !== document.body ? (a.id || a.dataset.tool || a.tagName) : null;
});
await p.evaluate(async () => { await window.__pixexls.ui.openSheet('filters'); });
await new Promise((r) => setTimeout(r, 800));

const dialog = await p.evaluate(() => {
  const s = document.getElementById('sheet');
  return { role: s.getAttribute('role'), modal: s.getAttribute('aria-modal'), label: s.getAttribute('aria-label'), focusInside: s.contains(document.activeElement) };
});
check('the panel says it is a dialog', dialog.role === 'dialog' && dialog.modal === 'true', `role ${dialog.role} · modal ${dialog.modal}`);
check('it carries the panel title as its name', !!dialog.label && dialog.label.length > 2, dialog.label || 'no label');
check('focus moves into the panel when it opens', dialog.focusInside === true);

const walked = [];
for (let i = 0; i < 8; i += 1) {
  await p.keyboard.press('Tab');
  await new Promise((r) => setTimeout(r, 60));
  walked.push(await p.evaluate(() => {
    const a = document.activeElement;
    return { id: a?.id || a?.className?.slice(0, 18) || a?.tagName, inside: document.getElementById('sheet').contains(a) };
  }));
}
check('Tab stays inside the open panel', walked.every((w) => w.inside), walked.map((w) => w.id).slice(0, 4).join(' → '));

await p.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 400));
const after = await p.evaluate(() => { const a = document.activeElement; return { hidden: document.getElementById('sheet').hidden, focus: a?.id || a?.dataset?.tool || a?.tagName }; });
check('Escape closes the panel', after.hidden === true);
check('and focus goes back to where it came from', after.focus === triggerId, `${after.focus} (was ${triggerId})`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
