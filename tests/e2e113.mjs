import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9r E2E: the keyboard basics and panel drag a designer reaches for first —
// Delete removes the selected layer, arrows nudge it, and a row drag reorders.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile113-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(900);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.newDocument({ name: 'keys', width: 600, height: 400, background: 'white' });
  const a = store.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 80, h: 60, fill: '#3366ff' });
  const b = store.addLayer('shape', { shape: 'circle', x: 200, y: 150, w: 80, h: 80, fill: '#ff6633' });
  store.bus.emit('layer:selected', b.id);
  return { layers: store.doc.layers.length, active: store.doc.activeLayerId, aId: a.id, bId: b.id, order: store.doc.layers.map((l) => l.id) };
});
check('في طبقتين والمختارة هي الأخيرة', setup.layers === 3 && setup.active === setup.bId, setup.active);

// arrows nudge the selected layer
await page.keyboard.press('ArrowRight');
await wait(250);
await page.keyboard.press('ArrowRight');
await wait(250);
const nudged = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { x: l.x, y: l.y };
}, setup.bId);
check('الأسهم بتحرّك الطبقة المختارة', nudged.x === 202, `x=${nudged.x}`);

// Delete removes it
await page.keyboard.press('Delete');
await wait(400);
const deleted = await page.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.length }));
check('Delete بيمسح الطبقة المختارة', deleted.layers === setup.layers - 1, `${setup.layers} → ${deleted.layers}`);

// drag the first row onto the last position and see the order change
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
const orderBefore = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.id));
// The panel listens for pointer events on the row handle and moves the row under the
// pointer, so the drag is driven with pointer events (deterministic, and the same path
// a finger or a mouse takes).
const dragResult = await page.evaluate(async () => {
  const rows = [...document.querySelectorAll('#layer-list .layer-item')];
  if (rows.length < 2) return { ok: false, rows: rows.length };
  const last = rows[rows.length - 1];
  const first = rows[0];
  const handle = last.querySelector('[data-drag]');
  if (!handle) return { ok: false, rows: rows.length, reason: 'noHandle' };
  const hr = handle.getBoundingClientRect();
  const fr = first.getBoundingClientRect();
  handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: hr.left + 5, clientY: hr.top + 5 }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: fr.left + fr.width / 2, clientY: fr.top + fr.height / 2 }));
  const mid = [...document.querySelectorAll('#layer-list .layer-item')].map((r) => r.dataset.id);
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: fr.left + fr.width / 2, clientY: fr.top + fr.height / 2 }));
  await new Promise((r) => setTimeout(r, 600));
  return { ok: true, rows: rows.length, mid, order: window.__pixexls.store.doc.layers.map((l) => l.id) };
});
check('لوحة الطبقات فيها صفوف قابلة للسحب', dragResult.ok === true && dragResult.rows >= 2, JSON.stringify(dragResult.rows));
const orderAfter = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => l.id));
check('سحب الصف بغيّر ترتيب الطبقات', JSON.stringify(orderBefore) !== JSON.stringify(orderAfter), `${JSON.stringify(orderBefore.slice(0, 3))} → ${JSON.stringify(orderAfter.slice(0, 3))}`);
check('والترتيب الجديد اتخزن في المستند', orderAfter[0] === orderBefore[orderBefore.length - 1], String(orderAfter[0]));
await page.screenshot({ path: 'tests/shots/1200-keys.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
