import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6k E2E: reordering timeline frames, and the keyboard-shortcuts sheet
// (the list must match shortcuts that actually work).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile55-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// --- three frames, each tagged by the layer's x so the order is visible
const ids = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const a = store.addLayer('shape');
  store.updateLayer(a.id, { x: 100, y: 100, w: 120, h: 120, fill: '#ff0000' }, { coalesce: false });
  store.addFrame();                     // frame 0 keeps x = 100
  store.addFrame();                     // frame 1 starts as a copy
  store.updateLayer(a.id, { x: 300 }, { coalesce: false });
  store.saveCurrentFrame();             // frame 1 = x 300
  store.addFrame();                     // frame 2 starts as a copy of frame 1
  store.updateLayer(a.id, { x: 500 }, { coalesce: false });
  store.saveCurrentFrame();             // frame 2 = x 500
  return store.frames().map((f) => f.id);
});
check('٣ إطارات جاهزة', ids.length === 3, ids.length + ' إطار');

const move = await page.evaluate((idsIn) => {
  const { store } = window.__pixexls;
  const before = store.frames().map((f) => f.id);
  const r = store.moveFrame(1, 1);          // middle frame goes one step later
  const after = store.frames().map((f) => f.id);
  const r2 = store.moveFrame(0, -1);        // already first → refused
  const r3 = store.moveFrame(2, 1);         // already last → refused
  return { before, after, ok: r.ok, index: r.index, edge1: r2.reason, edge2: r3.reason, active: store.activeFrame };
}, ids);
check('الإطار بيتحرك خطوة لقدام', move.ok && move.after[2] === move.before[1] && move.after[1] === move.before[2], move.after.join(','));
check('مش ممكن تخرج برّه الحدود', move.edge1 === 'frameEdge' && move.edge2 === 'frameEdge', `${move.edge1}/${move.edge2}`);

// --- the buttons in the timeline strip do the same thing
await page.click('[data-btab="timeline"]');
await wait(700);
const beforeUi = await page.evaluate(() => window.__pixexls.store.frames().map((f) => f.id));
await page.evaluate(() => { const s = window.__pixexls.store; s.activeFrame = 0; });
await page.click('[data-btab="timeline"]');
await wait(500);
const leftDisabled = await page.evaluate(() => document.querySelector('#tl-move-l').disabled);
check('زر التقديم مقفول على أول إطار', leftDisabled === true, String(leftDisabled));
await page.evaluate(() => { window.__pixexls.store.activeFrame = 1; });
await page.click('[data-btab="timeline"]');
await wait(500);
await page.click('#tl-move-r');
await wait(600);
const afterUi = await page.evaluate(() => ({ ids: window.__pixexls.store.frames().map((f) => f.id), active: window.__pixexls.store.activeFrame, toast: document.querySelector('.toast, #toast')?.textContent || '' }));
check('زر الشريط بيحرّك الإطار فعلًا', afterUi.ids[2] === beforeUi[1], afterUi.ids.join(','));
check('الإطار النشط بيفضل متابع بعد النقل', afterUi.active === 2, String(afterUi.active));

// --- undo puts the order back
const undone = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.undo();
  return store.frames().map((f) => f.id);
});
check('التراجع بيرجّع ترتيب الإطارات', undone[1] === beforeUi[1], undone.join(','));

// --- the shortcuts sheet is real, not a «قريبًا» item
await page.evaluate(() => {
  const menu = [...document.querySelectorAll('.menu-btn')].find((b) => /مساعدة|Help/.test(b.textContent));
  menu.click();
});
await wait(400);
const item = await page.evaluate(() => {
  const it = [...document.querySelectorAll('.mi')].find((b) => /الاختصارات|Keyboard shortcuts/.test(b.textContent));
  return it ? { disabled: it.disabled, text: it.textContent.replace(/\s+/g, ' ').trim() } : null;
});
check('بند الاختصارات مش «قريبًا»', item && !item.disabled, JSON.stringify(item));
await page.evaluate(() => {
  const it = [...document.querySelectorAll('.mi')].find((b) => /الاختصارات|Keyboard shortcuts/.test(b.textContent));
  it.click();
});
await wait(600);
const sheet = await page.evaluate(() => {
  const open = document.querySelector('#sheet, .sheet');
  return {
    visible: !!open && open.getBoundingClientRect().height > 100,
    title: open?.querySelector('h2, .sheet-title')?.textContent?.trim() || '',
    keys: [...document.querySelectorAll('.kbd')].map((k) => k.textContent.trim()),
    text: open?.textContent || ''
  };
});
check('شيت الاختصارات بيفتح', sheet.visible && /الاختصارات|shortcuts/i.test(sheet.title), sheet.title);
check('فيه كل الاختصارات الشغالة', sheet.keys.length >= 10 && sheet.keys.some((k) => /Ctrl \+ Z/.test(k)) && sheet.keys.some((k) => /Shift \+ F/.test(k)), sheet.keys.join(' | '));
check('مفيش اختصار مخترع في القايمة', !/3D|فيديو|video/i.test(sheet.text), '');

await page.screenshot({ path: '/workspace/pixexls/tests/shots/600-shortcuts.png' });
await page.keyboard.press('Escape');
await wait(400);

// --- the listed shortcuts really work: Ctrl+Z undoes a new layer
const undoReal = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  store.addLayer('shape');
  return { before, after: store.doc.layers.length };
});
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await wait(500);
const undoAfter = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
check('Ctrl+Z بيتراجع فعلًا زي ما مكتوب', undoReal.after === undoReal.before + 1 && undoAfter === undoReal.before, `${undoReal.before} → ${undoReal.after} → ${undoAfter}`);

check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
