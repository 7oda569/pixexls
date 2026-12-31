// req. 274 — a panel that breaks must not take the editor with it. The test breaks a panel on purpose
// (the layers panel, with the document's layer list made unreadable), then reads what the person gets:
// a named error, a way to try again, and a way out. The editor behind it has to keep working.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 }); // a phone: panels open as sheets, not as docked columns
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// A panel that works, first, so the failure below is a change and not the normal state.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 700));
const good = await p.evaluate(() => ({ title: (document.querySelector('#sheet-title') || {}).textContent, hasError: !!document.querySelector('#pe-retry') }));
check('a healthy panel opens normally', !!good.title && good.hasError === false, good.title);

// Break the thing the panel reads, then open it again.
const broken = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  // Break only what the mask panel reads, so the failure happens inside the panel's own factory and
  // nowhere else — the point is to test the boundary, not to break the editor.
  window.__savedWand = s.toolSettings.wand;
  s.toolSettings.wand = null;
  window.__pixexls.shell.ui.openSheet('mask');
  await new Promise((r) => setTimeout(r, 800));
  return {
    title: (document.querySelector('#sheet-title') || {}).textContent || '',
    body: (document.querySelector('#sheet-body') || {}).textContent?.replace(/\s+/g, ' ').slice(0, 200) || '',
    retry: !!document.querySelector('#pe-retry'),
    report: !!document.querySelector('#pe-report'),
    guide: !!document.querySelector('#pe-guide'),
    namesPanel: /mask|الماسك/i.test((document.querySelector('#sheet-body') || {}).textContent || '')
  };
});
check('a broken panel shows an error instead of a white screen', broken.retry === true, broken.title);
check('the error names which panel failed', broken.namesPanel, broken.body.slice(0, 100));
check('there is a way to try again', broken.retry === true);
check('there is a way to report it', broken.report === true);
check('there is a way out to the guide', broken.guide === true);

// The editor behind the broken panel is still alive.
const alive = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const canvas = document.getElementById('view');
  const before = canvas ? canvas.width : 0;
  s.toolSettings.wand = window.__savedWand;
  const ok = s.doc.layers.length >= 1;
  const drew = !!canvas && before > 0;
  return { ok, drew, layers: s.doc.layers.length };
});
check('the document is still there behind the error', alive.ok === true, `${alive.layers} layers`);
check('the canvas is still alive', alive.drew === true);

// Pressing retry with the problem still present must not crash the app.
await p.evaluate(() => { window.__pixexls.store.toolSettings.wand = null; document.querySelector('#pe-retry')?.click(); });
await new Promise((r) => setTimeout(r, 800));
const retried = await p.evaluate(() => ({
  stillError: !!document.querySelector('#pe-retry'),
  appAlive: !!window.__pixexls && !!window.__pixexls.store
}));
check('retrying a still-broken panel stays in the error, not a crash', retried.stillError === true && retried.appAlive === true);

// And the way out works.
await p.evaluate(() => { window.__pixexls.store.toolSettings.wand = window.__savedWand; });
await p.evaluate(() => document.querySelector('#pe-guide')?.click());
await new Promise((r) => setTimeout(r, 1200));
const guided = await p.evaluate(() => ({ title: (document.querySelector('#sheet-title') || {}).textContent || '', body: (document.querySelector('#sheet-body') || {}).textContent?.length || 0 }));
check('the way out opens the user guide', guided.body > 50, `${guided.title} · ${guided.body} chars`);

check('no page errors escaped the boundary', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
