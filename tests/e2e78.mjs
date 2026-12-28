import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8f E2E: robustness — the timeline and the video export survive odd input.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile78-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. an empty document can still be animated and exported
const empty = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  const r = await videoEngine.exportFramesVideo(store, { scale: 0.3, perFrame: true });
  return { layers: store.doc.layers.length, ok: r.ok, bytes: r.bytes };
});
check('مستند فاضي بيتصدّر فيديو من غير كراش', empty.layers === 0 && empty.ok && empty.bytes > 0, `${empty.bytes} بايت`);

// 2. a frame with a broken snapshot does not take the export down
const broken = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  store.frames()[1].snap = { layers: 'not-an-array' };
  const r = await videoEngine.exportFramesVideo(store, { scale: 0.3, perFrame: true });
  return { ok: r.ok, bytes: r.bytes, frames: r.frames };
});
check('إطار بمحتوى تالف ما بيوقعش التصدير', broken.bytes > 0, JSON.stringify(broken));

// 3. durations are clamped and junk input is ignored
const durations = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.setFrameDuration(0, 1);
  const low = store.frames()[0].duration;
  store.setFrameDuration(0, 'abc');
  const junk = store.frames()[0].duration;
  store.setFrameDuration(0, 4800);
  const high = store.frames()[0].duration;
  return { low, junk, high };
});
check('المدة بتتقص من تحت (١ → ٥٠)', durations.low === 50, String(durations.low));
check('مدخل غريب بيرجع للافتراضي', durations.junk === 200, String(durations.junk));
check('المدة الكبيرة مقبولة لحد ٥٠٠٠', durations.high === 4800, String(durations.high));

// 4. names are trimmed to 40 characters and spaces are refused
const names = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const long = 'x'.repeat(120);
  store.renameFrame(0, long);
  const trimmed = store.frames()[0].name.length;
  const empty = store.renameFrame(0, '   ');
  return { trimmed, emptyOk: empty.ok, name: store.frames()[0].name.slice(0, 6) };
});
check('الاسم بيتقص عند ٤٠ حرف', names.trimmed === 40, String(names.trimmed));
check('الاسم الفاضي بيرفض', names.emptyOk === false, String(names.emptyOk));

// 5. tween clamps the number of in-between frames
const tween = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  const many = store.tweenFrames(0, 1, 999, 'linear');
  const count = store.frames().length;
  const none = store.tweenFrames(0, 1, 0, 'linear');
  return { added: many.added, count, noneAdded: none.added };
});
check('عدد إطارات الانتقال بيتقص عند ١٢', tween.added === 12, String(tween.added));
check('انتقال بـ٠ خطوة بياخد خطوة واحدة على الأقل', tween.noneAdded >= 1, String(tween.noneAdded));

// 6. rapid duplicate/delete leaves the strip consistent
const rapid = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.frames = [];
  store.addFrame();
  for (let i = 0; i < 8; i += 1) { store.duplicateFrame(0); store.deleteFrame(0); }
  await new Promise((r) => setTimeout(r, 300));
  return { frames: store.frames().length, active: store.activeFrame, valid: store.frames().every((f) => f.snap && f.id) };
});
check('تكرار/حذف سريع مابيسيبش إطارات بايظة', rapid.frames >= 1 && rapid.valid, JSON.stringify(rapid));

// 7. deleting every frame is refused at the last one
const last = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.frames = [];
  store.addFrame();
  const r = store.deleteFrame(0);
  return { ok: r.ok, reason: r.reason, frames: store.frames().length };
});
check('مش ممكن تحذف آخر إطار', last.ok === false && last.frames === 1, `${last.reason} · ${last.frames}`);

check('مفيش أخطاء صفحة خالص', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/840-robust.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
