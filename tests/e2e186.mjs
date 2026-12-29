// A look (ready colour grade) applied to the whole clip: every frame and the live canvas get
// the same non-destructive adjust/filter values, and one undo takes it back.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile186-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(1200);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const mk = (color) => {
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
    const g = cv.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 200, 200);
    return cv.toDataURL('image/png');
  };
  store.addImageLayer(mk('#c81e3c'), 200, 200, 'إطار ١');
  store.saveCurrentFrame();
  store.addFrame();
  store.addImageLayer(mk('#1e7fc8'), 200, 200, 'إطار ٢');
  store.saveCurrentFrame();
  store.addFrame();
  store.addImageLayer(mk('#37b24d'), 200, 200, 'إطار ٣');
  await new Promise((r) => setTimeout(r, 500));
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 700));
  return { frames: store.frames().length };
});
await wait(400);
check('إطارات جاهزة للتجربة (٢ على الأقل)', setup.frames >= 2, String(setup.frames));

const sample = () => page.evaluate(async () => {
  const mod = await import('./js/engines/export-engine.js');
  const url = mod.flatten(window.__pixexls.store.doc).toDataURL();
  return `${url.length}:${url.slice(600, 900)}`;
});
const before = await sample();

const applied = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const sel = document.querySelector('#tl-look');
  const btn = document.querySelector('#tl-look-apply');
  if (!sel || !btn) return { ok: false, reason: 'noControl' };
  sel.value = 'bw';
  btn.click();
  await new Promise((r) => setTimeout(r, 800));
  const perFrame = store.frames().map((f) => (f.snap?.layers || []).map((l) => ({
    sat: l.adjust?.saturation, con: l.adjust?.contrast, clarity: l.filters?.clarity
  })));
  const live = store.doc.layers.map((l) => ({ sat: l.adjust?.saturation, con: l.adjust?.contrast }));
  return { ok: true, perFrame, live, frames: store.frames().length };
});
check('اللوك اتطبّق على كل إطار', applied.ok && applied.perFrame.every((f) => f.length && f.every((l) => l.sat === -100 && l.con === 30)),
  applied.ok ? JSON.stringify(applied.perFrame.map((f) => f.map((l) => `${l.sat}/${l.con}`))) : applied.reason);
check('واللوك اتطبّق على الكانفس الحالي', applied.ok && applied.live.every((l) => l.sat === -100 && l.con === 30), applied.ok ? JSON.stringify(applied.live) : '');
check('الفلاتر جوه اللوك نزلت كمان (clarity)', applied.ok && applied.perFrame.every((f) => f.every((l) => l.clarity === 22)), applied.ok ? JSON.stringify(applied.perFrame[0]) : '');

const after = await sample();
check('البكسلات اتغيرت فعلًا (أبيض وأسود)', before !== after, `${before.slice(0, 12)} → ${after.slice(0, 12)}`);

const undone = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.undo();
  await new Promise((r) => setTimeout(r, 500));
  const perFrame = store.frames().map((f) => (f.snap?.layers || []).map((l) => l.adjust?.saturation));
  return perFrame.every((f) => f.every((s) => s == null || s === 0));
});
const keptLook = await page.evaluate(() => document.querySelector('#tl-look')?.value);
check('اللوك المختار بيفضل في القائمة بعد التطبيق', keptLook === 'bw', String(keptLook));

check('تراجع واحد بيرجّع الكل', undone === true, String(undone));

await page.evaluate(() => { document.querySelector('#tl-look')?.scrollIntoView({ block: 'center' }); });
await wait(400);
await page.screenshot({ path: '/downloads/look-all-frames-130.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
