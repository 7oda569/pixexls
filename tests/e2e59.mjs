import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6p E2E: contextual tool suggestions — chips that follow the tool and the
// selection, and every chip runs a real action.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile59-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const chips = async () => page.evaluate(() => [...document.querySelectorAll('.sg-chip')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
const barVisible = async () => page.evaluate(() => {
  const el = document.getElementById('suggest-bar');
  return !!el && !el.hidden && el.getBoundingClientRect().height > 8;
});

// a document with something in it, then the brush tool
await page.evaluate(() => {
  const { store } = window.__pixexls;
  if (!store.doc.layers.length) {
    const s = store.addLayer('shape');
    store.updateLayer(s.id, { x: 200, y: 200, w: 300, h: 300, fill: '#8b5cf6' }, { coalesce: false });
  }
  store.deselect();
  store.setTool('brush');
});
await wait(400);
const brushChips = await chips();
check('شريط الاقتراحات ظاهر مع الفرشاة', await barVisible() && brushChips.length > 0, brushChips.join(' | '));
check('مع الفرشاة من غير تحديد بيقترح «حدد الكل»', brushChips.some((t) => /حدد الكل/.test(t)), brushChips.join(' | '));

// running «حدد الكل» really creates a selection and swaps the suggestions
const selBefore = await page.evaluate(() => { const s = window.__pixexls.store.selection; return !!(s.bounds || (s.active && s.path)); });
await page.evaluate(() => {
  const chip = [...document.querySelectorAll('.sg-chip')].find((b) => /حدد الكل/.test(b.textContent));
  chip.click();
});
await wait(600);
const selAfter = await page.evaluate(() => { const s = window.__pixexls.store.selection; return !!(s.bounds || (s.active && s.path)); });
check('«حدد الكل» بيعمل تحديد فعلي', !selBefore && selAfter, `${selBefore} → ${selAfter}`);
const selChips = await chips();
check('الاقتراحات بتتغير لما يبقى فيه تحديد', selChips.some((t) => /املأ التحديد/.test(t)) && selChips.some((t) => /اعكس التحديد/.test(t)), selChips.join(' | '));

// «املأ التحديد» really fills: on a raster layer the canvas gets more pixels
await page.evaluate(() => {
  const { store } = window.__pixexls;
  const r = store.addLayer('raster');
  store.doc.activeLayerId = r.id;
  store.bus.emit('layer:selected', r.id);
});
await wait(500);
const filled = await page.evaluate(async () => {
  const px = () => { const cv = document.getElementById('view'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; };
  const before = px();
  const chip = [...document.querySelectorAll('.sg-chip')].find((b) => /املأ التحديد/.test(b.textContent));
  chip.click();
  await new Promise((r) => setTimeout(r, 700));
  return { before, after: px() };
});
check('«املأ التحديد» بيلوّن فعلًا', filled.after > filled.before, `${filled.before} → ${filled.after} px`);

// tool-specific: a text layer + text tool offers editing
const textChips = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.deselect();
  const t = store.addLayer('text');
  store.setTool('text');
  store.doc.activeLayerId = t.id;
  store.bus.emit('layer:selected', t.id);
  await new Promise((r) => setTimeout(r, 500));
  return [...document.querySelectorAll('.sg-chip')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
});
check('مع طبقة نص + أداة النص بيقترح «عدّل النص»', textChips.some((t) => /عدّل النص/.test(t)), textChips.join(' | '));

// clicking it opens the text sheet
await page.evaluate(() => {
  const chip = [...document.querySelectorAll('.sg-chip')].find((b) => /عدّل النص/.test(b.textContent));
  chip.click();
});
await wait(700);
const textSheet = await page.evaluate(() => {
  const sheet = document.getElementById('sheet') || document.querySelector('.sheet');
  return { open: !!sheet && !sheet.hidden, title: document.getElementById('sheet-title')?.textContent?.trim() || '' };
});
check('«عدّل النص» بيفتح محرّر النص', textSheet.open, textSheet.title);
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await wait(400);

// no dead chips, no duplicates, and the count stays small
const shape = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.deselect();
  store.setTool('select-rect');
  await new Promise((r) => setTimeout(r, 400));
  const labels = [...document.querySelectorAll('.sg-chip')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  return { labels, unique: new Set(labels).size === labels.length, few: labels.length <= 5 };
});
check('مفيش اقتراح مكرر وأقصى ٥', shape.unique && shape.few, shape.labels.join(' | '));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/640-suggestions.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
