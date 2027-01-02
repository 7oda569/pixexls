// Workspace profiles, on the real screen: the panel that was a dead button now opens, lists the four
// built-in layouts, and applying one really moves the docked panels — checked on the shell's own state
// and on the visible tabs, not on the sheet's text.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const opened = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('workspaces'); await w(800);
  return { rows: document.querySelectorAll('[data-ws-row]').length, now: document.querySelector('#ws-now')?.textContent || '' };
});
check('1 · اللوحة بتفتح (كانت زرار ميت)', opened.rows >= 4, `${opened.rows} تخطيط`);
check('2 · وبتقول التخطيط الشغال دلوقتي', /دلوقتي/.test(opened.now), opened.now);

const applied = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const before = { ...window.__pixexls.shell.docked };
  const row = [...document.querySelectorAll('[data-ws-row]')].find((r) => r.dataset.wsRow === 'builtin:video');
  row?.querySelector('[data-ws-act="apply"]')?.click();
  await w(700);
  const after = { ...window.__pixexls.shell.docked };
  const activeTab = document.querySelector('#bottom-tabs .ptab.active')?.dataset.btab || '';
  const saved = JSON.parse(localStorage.getItem('pixexls.layout') || '{}');
  return { before, after, activeTab, saved };
});
check('3 · «طبّق» حرّك اللوحة السفلية للتايم لاين', applied.after.bottom === 'timeline', `${applied.before.bottom} → ${applied.after.bottom}`);
check('4 · والتبويب الظاهر بقى التايم لاين', applied.activeTab === 'timeline', applied.activeTab || 'مفيش');
check('5 · والتخطيط اتحفظ للمرة الجاية', applied.saved.bottom === 'timeline', JSON.stringify(applied.saved));

const saved = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  window.prompt = () => 'تخطيط الاختبار';
  document.querySelector('#ws-save')?.click(); await w(600);
  return [...document.querySelectorAll('[data-ws-row]')].map((r) => r.dataset.wsRow);
});
check('6 · حفظ تخطيط جديد زوّد صف', saved.some((id) => !id.startsWith('builtin:')), saved.join(','));

await p.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
const survived = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  return { ...window.__pixexls.shell.docked };
});
check('7 · التخطيط فضل بعد الريلود', survived.bottom === 'timeline', JSON.stringify(survived));
check('8 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await p.screenshot({ path: '/downloads/workspace-0149-66.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
