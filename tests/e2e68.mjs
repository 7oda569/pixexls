import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7a E2E: arrow-key nudging of the active layer (1px, Shift = 10px).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile68-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 300, y: 200, w: 160, h: 160, fill: '#8b5cf6' }, { coalesce: false });
  store.doc.activeLayerId = s.id;
  return { x: store.active.x, y: store.active.y, id: s.id };
});
const pos = async () => page.evaluate(() => ({ x: Math.round(window.__pixexls.store.active.x), y: Math.round(window.__pixexls.store.active.y) }));

await page.keyboard.press('ArrowRight');
await wait(250);
let p1 = await pos();
check('السهم اليمين بيحرّك ١px', p1.x === setup.x + 1 && p1.y === setup.y, `${setup.x},${setup.y} → ${p1.x},${p1.y}`);

await page.keyboard.down('Shift');
await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
await wait(250);
let p2 = await pos();
check('Shift + سهم بيحرّك ١٠px', p2.x === p1.x + 10, `${p1.x} → ${p2.x}`);

await page.keyboard.press('ArrowDown');
await wait(250);
let p3 = await pos();
check('السهم تحت بيحرّك راسي', p3.y === setup.y + 1, `${setup.y} → ${p3.y}`);

await page.keyboard.down('Shift');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await page.keyboard.up('Shift');
await wait(250);
let p4 = await pos();
check('Shift + سهم فوق بيرجّع ٢٠px', p4.y === setup.y + 1 - 20, `${p3.y} → ${p4.y}`);

// one undo puts it back where it was
const undone = await page.evaluate(() => { window.__pixexls.store.undo(); const l = window.__pixexls.store.active; return { x: Math.round(l.x), y: Math.round(l.y) }; });
check('التراجع بيرجّع الموضع', undone.x === setup.x && undone.y === setup.y, `${undone.x},${undone.y}`);

// with nothing selected nothing breaks
const idle = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.activeLayerId = null;
  store.selection.clear();
  await new Promise((r) => setTimeout(r, 200));
  return store.doc.layers.length;
});
await page.keyboard.press('ArrowLeft');
await wait(200);
const afterIdle = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('من غير طبقة محددة مفيش كراش', idle === afterIdle && errors.length === 0, `${idle}/${afterIdle}`);

// the sheet lists the arrows as fixed (not editable)
await page.evaluate(() => window.__pixexls.ui.openSheet('shortcuts'));
await wait(600);
const sheet = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-row]')].map((li) => ({
    id: li.dataset.row,
    kbd: li.querySelector('.kbd')?.textContent.trim(),
    edit: !!li.querySelector('[data-edit]'),
    fixed: !!li.querySelector('.kb-fixed')
  }));
  return { rows, arrows: rows.filter((r) => /^nudge/.test(r.id)) };
});
check('الأسهم ظاهرة في شيت الاختصارات', sheet.arrows.length === 4 && sheet.arrows.every((r) => /Arrow/.test(r.kbd)), sheet.arrows.map((r) => r.kbd).join(' | '));
check('الأسهم معلمة «ثابت» ومش قابلة للتعديل', sheet.arrows.every((r) => r.fixed && !r.edit), JSON.stringify(sheet.arrows[0]));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/730-nudge.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
