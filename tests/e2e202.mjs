// Keyboard operation of the layers panel, plus the two things a screen-reader or keyboard user
// hits first: buttons whose only name is a glyph, and focus you cannot see.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile202-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

// three known layers, bottom-first in the document
await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const layer of [...store.doc.layers]) store.deleteLayer(layer.id);
  for (const name of ['أ', 'ب', 'ج']) store.addLayer('shape', { shape: 'rect', name });
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
});
await wait(400);

const names = () => page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.name).join(','));
const order = await names();
check('الطبقات اتظبطت للاختبار', order === 'أ,ب,ج', order);

// rows are reachable by keyboard at all
const rows = await page.evaluate(() => {
  const list = [...document.querySelectorAll('#sheet-body .layer-list .layer-item')];
  return list.map((r) => ({ id: r.dataset.id, tab: r.getAttribute('tabindex'), role: r.getAttribute('role') }));
});
check('صفوف الطبقات بتاخد فوكس بالكيبورد', rows.length === 3 && rows.every((r) => r.tab === '0' && r.role === 'option'), `${rows.length} صف`);

// focus the top row and walk down with the arrow keys
await page.evaluate(() => document.querySelector('#sheet-body .layer-list .layer-item').focus());
await wait(150);
const focusedBefore = await page.evaluate(() => document.activeElement?.dataset?.id || '');
await page.keyboard.press('ArrowDown');
await wait(350);
const afterDown = await page.evaluate(() => ({
  active: window.__pixexls.store.doc.activeLayerId,
  focused: document.activeElement?.dataset?.id || '',
  list: [...document.querySelectorAll('#sheet-body .layer-list .layer-item')].map((r) => r.dataset.id)
}));
check('سهم لتحت بينقل التحديد ويحرّك الفوكس', afterDown.active === afterDown.list[1] && afterDown.focused === afterDown.list[1],
  `فوكس ${focusedBefore.slice(-4)} → ${afterDown.focused.slice(-4)}`);

// Alt+ArrowDown moves the layer itself one step down and the order has to be exact
const beforeMove = await names();
await page.keyboard.down('Alt');
await page.keyboard.press('ArrowDown');
await page.keyboard.up('Alt');
await wait(400);
const afterMove = await names();
// The panel is top-first and doc.layers is bottom-first, so moving the selected row one step down
// the list means it moves one step down the stack: أ,ب,ج becomes ب,أ,ج (not أ,ج,ب).
check('Alt+سهم بيرتّب الطبقة خطوة واحدة بالحرف', beforeMove === 'أ,ب,ج' && afterMove === 'ب,أ,ج', `${beforeMove} → ${afterMove}`);
const focusKept = await page.evaluate(() => !!document.activeElement?.dataset?.id);
check('الفوكس بيفضل على نفس الصف بعد الترتيب', focusKept, String(focusKept));

// Delete removes the focused layer, Ctrl+Z brings it back
const countBefore = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.keyboard.press('Delete');
await wait(450);
const countAfter = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('Delete بيشيل الطبقة المحددة', countAfter === countBefore - 1, `${countBefore} → ${countAfter}`);
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await wait(500);
const countUndo = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('Ctrl+Z بيرجّع الطبقة', countUndo === countBefore, `${countAfter} → ${countUndo}`);

// focus ring exists and is visible
const ring = await page.evaluate(() => {
  const style = getComputedStyle(document.querySelector('#sheet-body .layer-item'));
  const sheets = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } });
  const has = sheets.some((r) => String(r.selectorText || '').includes(':focus-visible'));
  return { has, outlineWidth: style.outlineWidth };
});
check('فيه قاعدة :focus-visible في الستايل', ring.has === true, String(ring.has));

// no button whose only name is a glyph
const audit = await page.evaluate(() => {
  const explicit = (el) => (el.getAttribute('aria-label') || '').trim() || (el.getAttribute('title') || '').trim();
  const text = (el) => (el.innerText || '').trim();
  const weak = (s) => !s || (s.length <= 2 && !/[\p{L}\p{N}]/u.test(s));
  const btns = [...document.querySelectorAll('button, [role="button"], a[href]')].filter((el) => el.getClientRects().length);
  const bad = btns.filter((el) => weak(explicit(el)) && weak(text(el)));
  return { total: btns.length, bad: bad.map((el) => el.id || el.className.toString().split(' ')[0] || el.tagName) };
});
check('مفيش زرار اسمه رمز لوحده', audit.bad.length === 0, audit.bad.join(', ') || `${audit.total} زرار`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/downloads/keyboard-layers-202.png' });

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
