// Polish pass, measured on the published site: one line for the update notice, one compact row per
// workspace, the palette's last row fully visible, and a plain sentence when the preview has nothing to
// show. Every check reads the screen, not the stylesheet.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2800));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

// 1 · The update notice on one line.
const pill = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const m = await import(new URL('js/engines/sw-update.js', location.href).href);
  m.showUpdateNotice(() => {}); await w(300);
  const el = document.getElementById('update-pill');
  const r = el.getBoundingClientRect();
  return { h: Math.round(r.height), lines: r.height <= 36 ? 1 : 2, fits: r.width <= window.innerWidth, text: (el.textContent || '').trim() };
});
check('١ · حبّة التحديث على سطر واحد وجوّه الشاشة', pill.lines <= 1 && pill.fits, `${pill.h}px · ${pill.text.slice(0, 40)}`);

// 2 · A compact workspace row.
await p.evaluate(async () => { await window.__pixexls.ui.openSheet('workspaces'); });
await new Promise((r) => setTimeout(r, 900));
const ws = await p.evaluate(() => {
  const row = document.querySelector('[data-ws-row]');
  const r = row.getBoundingClientRect();
  const applyBtn = row.querySelector('[data-ws-act="apply"]');
  const br = applyBtn.getBoundingClientRect();
  return { h: Math.round(r.height), sameLine: Math.abs((br.top + br.height / 2) - (r.top + r.height / 2)) < 12 };
});
check('٢ · صف التخطيط مضغوط في سطر واحد', ws.h <= 56 && ws.sameLine === true, `${ws.h}px`);

// 3 · The palette's last row is fully visible above the footer.
await p.evaluate(async () => { document.querySelector('#sheet-close')?.click(); });
const palette = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('menu'); await w(300);
  document.querySelector('[data-menu-run="help:1"]')?.click(); await w(800);
  const list = document.getElementById('cp-list');
  const foot = document.querySelector('.cp-foot');
  const rows = [...(list?.children || [])];
  const last = rows[rows.length - 1];
  if (!last || !foot) return { ok: false };
  list.scrollTop = list.scrollHeight;
  const lr = last.getBoundingClientRect();
  const fr = foot.getBoundingClientRect();
  return { ok: lr.bottom <= fr.top + 1, lastBottom: Math.round(lr.bottom), footTop: Math.round(fr.top) };
});
check('٣ · آخر صف في لوحة الأوامر مش تحت الشريط', palette.ok === true, `${palette.lastBottom} ≤ ${palette.footTop}`);

// 4 · The preview says the design is empty instead of showing a dark rectangle.
const preview = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('.cp-scrim')?.remove();
  document.getElementById('bp-open')?.click(); await w(1200);
  const note = document.querySelector('#big-preview .bp-empty');
  return { hasNote: !!note, text: (note?.textContent || '').trim().slice(0, 50), visible: note ? note.getBoundingClientRect().height > 4 : false };
});
check('٤ · المعاينة بتقول إن التصميم فاضي', preview.hasNote === true && preview.visible === true, preview.text);
check('٥ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await p.screenshot({ path: '/downloads/polish-0149-70.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
