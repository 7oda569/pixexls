// req. 146 — the desktop dock holds the panels: asking for layers/adjust/text docks them beside the
// canvas instead of covering the work with the phone sheet, and the choice survives a reload.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (name, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${name}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${name}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const boot = async (w, h) => {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/`, { waitUntil: 'load' });
  await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
  await p.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 2200));
  return { p, errors };
};

// ---- desktop ----
const { p, errors } = await boot(1440, 900);
const state = () => p.evaluate(() => ({
  sheetHidden: document.getElementById('sheet').hidden,
  side: window.__pixexls.shell.docked.side,
  dockHtml: (document.getElementById('side-body').textContent || '').trim().length,
  activeTab: document.querySelector('#side-tabs .ptab.active')?.dataset.stab || null
}));

const s0 = await state();
check('the dock starts on the layers panel', s0.side === 'layers' && s0.activeTab === 'layers', `side ${s0.side}`);

// A real click on the dock tab, not a store call.
await p.evaluate(() => document.querySelector('#side-tabs [data-stab="adjust"]').click());
await new Promise((r) => setTimeout(r, 700));
const s1 = await state();
check('the adjust tab docks the adjust panel', s1.side === 'adjust' && s1.dockHtml > 40, `side ${s1.side} · ${s1.dockHtml} chars`);
check('the phone sheet stays closed on a wide screen', s1.sheetHidden === true);

// The same request through the app's own panel opener must dock, not cover the canvas.
await p.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 700));
const s2 = await state();
check('asking for the layers panel docks it', s2.side === 'layers' && s2.sheetHidden === true, `side ${s2.side}`);
check('the canvas is still on screen', await p.evaluate(() => {
  const c = document.getElementById('view');
  if (!c) return false;
  const r = c.getBoundingClientRect();
  return r.width > 200 && r.height > 200;
}));

await p.evaluate(() => window.__pixexls.ui.openSheet('text'));
await new Promise((r) => setTimeout(r, 700));
const s3 = await state();
check('asking for the text panel docks it', s3.side === 'text' && s3.sheetHidden === true, `side ${s3.side}`);

// The docked panel is remembered across a reload (req. 146).
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
const s4 = await state();
check('the docked panel survives a reload', s4.side === 'text' && s4.activeTab === 'text', `side ${s4.side} · tab ${s4.activeTab}`);
check('no page errors on desktop', errors.length === 0, errors.slice(0, 2).join(' | '));
await p.close();

// ---- phone: the sheet must still open ----
const { p: ph, errors: perr } = await boot(390, 844);
await ph.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 900));
const m = await ph.evaluate(() => ({ sheetHidden: document.getElementById('sheet').hidden, dockHtml: (document.getElementById('side-body')?.textContent || '').trim().length }));
check('on a phone the layers panel still opens as a sheet', m.sheetHidden === false);
check('and the phone dock stays empty', m.dockHtml === 0, `${m.dockHtml} chars`);
check('no page errors on phone', perr.length === 0, perr.slice(0, 2).join(' | '));
await ph.close();

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
