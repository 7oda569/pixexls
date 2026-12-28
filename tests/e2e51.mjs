import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6e E2E: keyframe tween between two frames (real interpolation).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile51-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const shape = store.addLayer('shape');
  store.updateLayer(shape.id, { x: 100, y: 100, w: 200, h: 200, fill: '#8b5cf6' }, { label: 'shape-fill', coalesce: false });
  store.addFrame();                  // frame 1 holds x=100
  store.addFrame();                  // frame 2 starts as a copy
  store.updateLayer(shape.id, { x: 700 }, { label: 'layer-props', coalesce: false });
  store.saveCurrentFrame();          // frame 2 now holds x=700
  const before = store.frames().length;
  const r = store.tweenFrames(0, 1, 4);
  const frames = store.frames();
  const xs = frames.map((f) => {
    const l = (f.snap.layers || []).find((x) => x.id === shape.id);
    return l ? Math.round(l.x) : null;
  });
  return { before, added: r.added, total: frames.length, xs, names: frames.map((f) => f.name) };
});

check('الانتقال ضاف إطارات بينية', out.total === out.before + 4, `${out.before} → ${out.total}`);
check('المواضع بتتدرّج بين الإطارين', out.xs[0] === 100 && out.xs[out.xs.length - 1] === 700, out.xs.join(' → '));
const middles = out.xs.slice(1, -1);
const increasing = middles.every((v, i) => i === 0 || v > middles[i - 1]);
check('المواضع البينية تصاعدية (استيفاء حقيقي)', increasing && middles.every((v) => v > 100 && v < 700), middles.join(', '));
check('الإطارات البينية متسمّية «انتقال»', out.names.slice(1, 5).every((n) => /انتقال/.test(n)), out.names.join(' | '));

// the timeline UI exposes the action and it works from the panel
await page.click('[data-btab="timeline"]');
await wait(600);
const ui = await page.evaluate(() => ({
  tweenBtn: !!document.querySelector('#tl-tween'),
  disabled: document.querySelector('#tl-tween')?.disabled ?? null,
  frames: document.querySelectorAll('.tl-frame').length
}));
check('زرار «انتقال بين إطارين» موجود في اللوحة', ui.tweenBtn && ui.disabled === false, `${ui.frames} frames`);
await page.evaluate(() => document.querySelector('#tl-tween').click());
await wait(700);
const after = await page.evaluate(() => document.querySelectorAll('.tl-frame').length);
check('الزرار بيضيف إطارات فعلًا', after > ui.frames, `${ui.frames} → ${after}`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/560-tween.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
