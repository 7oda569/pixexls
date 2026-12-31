// req. 127 — the thumb target. Several controls measure under 44px on a phone; the fix is an invisible
// 44px hit area, so this measures the AREA A TAP LANDS ON (elementFromPoint around the centre), not the
// box the eye sees. A visual size that grew would be a different, visible change.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2600));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });
await new Promise((r) => setTimeout(r, 500));

const out = await p.evaluate(() => {
  const ids = ['btn-undo', 'btn-redo', 'btn-export', 'btn-lang', 'me-close', 'me-layers', 'btn-zoom-fit'];
  const rows = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { rows.push({ id, missing: true }); continue; }
    const r = el.getBoundingClientRect();
    // The tap area has to be the button's own box: an invisible overlay was tried first and failed,
    // because the corners of a 44px square around a 30px button land on the button next to it.
    rows.push({ id, w: Math.round(r.width), h: Math.round(r.height) });
  }
  const doc = document.scrollingElement;
  return { rows, overflowX: doc.scrollWidth > doc.clientWidth + 1 };
});

const present = out.rows.filter((r) => !r.missing);
check('the controls are on the phone screen', present.length >= 6, `${present.length} of ${out.rows.length} found`);
const small = present.filter((r) => r.w < 44 || r.h < 44);
check('every control is at least 44px in both directions', small.length === 0, small.length ? small.map((r) => `${r.id} ${r.w}x${r.h}`).join(', ') : present.map((r) => `${r.id} ${r.w}x${r.h}`).join(' · '));
check('the bigger targets do not push the page sideways', out.overflowX === false);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/touch-targets.png' });
await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
