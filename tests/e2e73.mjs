import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 7z E2E: per-frame duration — each frame keeps its own time in the video.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile73-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const built = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 0, y: 0, w: 1080, h: 1080, fill: '#ff0000' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(s.id, { fill: '#0000ff' }, { coalesce: false });
  store.saveCurrentFrame();
  return { frames: store.frames().length, durations: store.frames().map((f) => f.duration) };
});
check('الإطارات الجديدة ليها مدة افتراضية', built.durations.every((d) => d === 200), built.durations.join(','));

const set = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const a = store.setFrameDuration(0, 300);
  const b = store.setFrameDuration(1, 900);
  const clamped = store.setFrameDuration(1, 99999);
  store.setFrameDuration(1, 900);
  return { a: a.duration, b: b.duration, clamped: clamped.duration, durations: store.frames().map((f) => f.duration) };
});
check('المدة بتتحفظ لكل إطار', set.durations.join(',') === '300,900', set.durations.join(','));
check('المدة بتتقص عند الحد الأقصى', set.clamped === 5000, String(set.clamped));

// export with per-frame timing and compare the real elapsed time
const video = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const t0 = performance.now();
  const r = await videoEngine.exportFramesVideo(store, { scale: 0.4, transition: 'none', perFrame: true });
  const elapsed = performance.now() - t0;
  return { ms: r.ms, bytes: r.bytes, elapsed: Math.round(elapsed), frames: r.frames };
});
check('الفيديو بيحترم مدد الإطارات (١٢٠٠ms متوقعة)', video.ms === 1200, `${video.ms}ms`);
check('التسجيل خد وقت قريب من المدة', Math.abs(video.elapsed - video.ms) < 900, `${video.elapsed}ms فعلي · ${video.ms}ms متوقع`);
check('الملف اتصدّر فعلًا', video.bytes > 1500, `${video.bytes} بايت`);

// the UI exposes the duration field
await page.click('[data-btab="timeline"]');
await wait(700);
const ui = await page.evaluate(() => {
  const input = document.querySelector('#tl-dur');
  return { exists: !!input, value: input?.value, min: input?.min, max: input?.max };
});
check('شريط الخط الزمني فيه خانة مدة الإطار', ui.exists && ui.min === '50' && ui.max === '5000', JSON.stringify(ui));

const viaUi = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const input = document.querySelector('#tl-dur');
  input.value = '450';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return { durations: store.frames().map((f) => f.duration), inputValue: input.value };
});
check('الخانة بتغيّر مدة الإطار النشط', viaUi.durations.includes(450), viaUi.durations.join(','));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/780-frame-duration.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
