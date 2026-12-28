import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8u E2E: a colour grade applied to every timeline frame — checked in pixels.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile93-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// three frames, each with a coloured shape
const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.width = 120; store.doc.height = 120;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  store.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 100, h: 100, fill: '#8b2b2b' });
  store.doc.frames = [];
  store.addFrame(); store.addFrame(); store.addFrame();
  for (let i = 0; i < 3; i++) { store.applyFrame(i); store.saveCurrentFrame(); }
  window.__pixexls.shell.openTimeline();
  return { frames: store.frames().length };
});
check('الخط الزمني فيه ٣ إطارات', setup.frames === 3, String(setup.frames));

// the control is in the timeline and applies to all frames
const applied = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  document.getElementById('tl-fx-s').value = '70';
  document.getElementById('tl-fx-c').value = '20';
  document.getElementById('tl-fx-apply').click();
  await new Promise((r) => setTimeout(r, 400));
  const perFrame = store.frames().map((f) => (f.snap.layers || []).map((l) => l.adjust?.saturation ?? null));
  const live = store.doc.layers.map((l) => l.adjust?.saturation ?? null);
  return { perFrame, live, toast: document.getElementById('toast')?.textContent || '' };
});
check('التأثير وصل لكل إطار', applied.perFrame.every((f) => f.every((v) => v === 70)), JSON.stringify(applied.perFrame));
check('ووصل للطبقات الظاهرة كمان', applied.live.every((v) => v === 70), JSON.stringify(applied.live));
check('فيه رسالة تأكيد', /اتطبق|applied/i.test(applied.toast), applied.toast.slice(0, 40));

// the pixels really changed, in every frame
const pixels = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const sample = (snap) => {
    const doc = validateDocument(JSON.parse(JSON.stringify(snap)));
    const cv = document.createElement('canvas');
    cv.width = 120; cv.height = 120;
    const ctx = cv.getContext('2d');
    renderDocument(doc, ctx, { scale: 1 });
    const d = ctx.getImageData(60, 60, 1, 1).data;
    return [d[0], d[1], d[2]];
  };
  const after = store.frames().map((f) => sample(f.snap));
  // now reset and measure again
  store.applyAdjustToAllFrames({ brightness: 0, contrast: 0, saturation: 0 });
  const before = store.frames().map((f) => sample(f.snap));
  return { after, before };
});
const sat = (p) => Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]);
check('كل إطار اتغير بكسليًا بعد التشبع', pixels.after.every((p, i) => JSON.stringify(p) !== JSON.stringify(pixels.before[i])), JSON.stringify(pixels.after[0]) + ' vs ' + JSON.stringify(pixels.before[0]));
check('والتشبع زوّد فرق اللون في نفس البكسل', pixels.after.every((p, i) => sat(p) > sat(pixels.before[i])), `${sat(pixels.before[0])} → ${sat(pixels.after[0])}`);

// reset brings every frame back
const reset = await page.evaluate(() => {
  const { store } = window.__pixexls;
  document.getElementById('tl-fx-reset').click();
  return store.frames().map((f) => (f.snap.layers || []).map((l) => l.adjust?.saturation ?? null));
});
check('«رجّع» بيرجّع كل الإطارات لصفر', reset.every((f) => f.every((v) => v === 0)), JSON.stringify(reset));

// a grade with no values is refused
const refused = await page.evaluate(() => {
  const { store } = window.__pixexls;
  return store.applyAdjustToAllFrames({});
});
check('طلب فاضي بيترفض', refused.ok === false && refused.reason === 'noAdjust', refused.reason);

// the graded frames survive save/reload
const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.applyAdjustToAllFrames({ saturation: 45 });
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return round.frames.map((f) => (f.snap.layers || []).map((l) => l.adjust?.saturation ?? null));
});
check('التأثير بيتحفظ مع المشروع', persisted.every((f) => f.every((v) => v === 45)), JSON.stringify(persisted));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/990-video-fx.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
