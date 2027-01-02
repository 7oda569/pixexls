// «كل الأوامر» in the menu must open the command palette — the audit found it re-opened the menu, which
// from inside the menu is a button that does nothing.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 1200 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2200));
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('menu'); await w(600);
  document.querySelector('[data-menu-run="help:1"]')?.click();
  await w(900);
  const palette = document.querySelector('.cp-box');
  const input = document.querySelector('#cp-input');
  const rows = document.querySelectorAll('#cp-list .cp-row, #cp-list > *').length;
  const sheetEl = document.querySelector('.sheet, #sheet');
  const visible = !!sheetEl && !sheetEl.hidden && sheetEl.getBoundingClientRect().height > 4 && getComputedStyle(sheetEl).display !== 'none';
  return { palette: !!palette, input: !!input, rows, menuOpen: visible ? (document.querySelector('#sheet-title')?.textContent || '').trim() : '' };
});
check('1 · «كل الأوامر» بتفتح لوحة الأوامر', out.palette === true);
check('2 · وفيها خانة كتابة', out.input === true);
check('3 · وفيها أوامر معروضة', out.rows >= 5, `${out.rows} أمر`);
check('4 · والقائمة اتقفلت', out.menuOpen !== 'القائمة', out.menuOpen || 'مقفولة');
check('5 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await p.screenshot({ path: '/downloads/palette-0149-68.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
