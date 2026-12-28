import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6u E2E: frame-to-frame transitions (cut / crossfade / slide / wipe) —
// they must actually blend, slide and wipe, and the video must contain them.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile63-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// two frames: left half red, then right half blue
const setup = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/animation-engine.js`);
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const a = store.addLayer('shape');
  store.updateLayer(a.id, { x: 0, y: 0, w: 1080, h: 1080, fill: '#ff0000' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(a.id, { x: 0, y: 0, w: 1080, h: 1080, fill: '#0000ff' }, { coalesce: false });
  store.saveCurrentFrame();
  return { frames: store.frames().length, transitions: engine.TRANSITIONS, hasVideo: !!videoEngine };
});
check('إطارين جاهزين + الانتقالات متاحة', setup.frames === 2 && setup.transitions.length === 4, setup.transitions.join(','));

// render a mid-transition frame for each kind and look at the pixels
const shots = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/animation-engine.js`);
  const { renderDocument } = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/render-engine.js`);
  const { validateDocument } = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/document-engine.js`);
  const W = 400, H = 400;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const painter = (snap) => {
    const doc = validateDocument(JSON.parse(JSON.stringify(snap)));
    const scratch = document.createElement('canvas');
    scratch.width = W; scratch.height = H;
    renderDocument(doc, scratch.getContext('2d'), { scale: Math.min(W / doc.width, H / doc.height) });
    return (target, dx = 0, dy = 0) => { target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.drawImage(scratch, dx, dy); target.restore(); };
  };
  const frames = store.frames();
  const A = painter(frames[0].snap);
  const B = painter(frames[1].snap);
  const sample = () => {
    const d = ctx.getImageData(0, 0, W, H).data;
    const at = (x, y) => { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    return { left: at(100, 200), mid: at(200, 200), right: at(300, 200) };
  };
  const out = {};
  for (const kind of ['none', 'fade', 'slide', 'wipe']) {
    engine.drawTransition(ctx, A, B, 0.5, kind, W, H);
    out[kind] = sample();
  }
  return out;
});
const isRed = (p) => p[0] > 150 && p[2] < 100;
const isBlue = (p) => p[2] > 150 && p[0] < 100;
const isMix = (p) => p[0] > 40 && p[2] > 40 && Math.abs(p[0] - p[2]) < 120;

check('القطع المباشر بيوري الإطار الأول عند النص', isRed(shots.none.mid), JSON.stringify(shots.none.mid));
check('التلاشي بيخلط الأحمر والأزرق', isMix(shots.fade.mid) && !isRed(shots.fade.mid), JSON.stringify(shots.fade.mid));
check('السحب: الشمال أحمر واليمين أزرق', isRed(shots.slide.left) && isBlue(shots.slide.right), `${shots.slide.left} | ${shots.slide.right}`);
check('المسح: النص الشمال اتكشف والتاني لسه أحمر', isBlue(shots.wipe.left) && isRed(shots.wipe.right), `${shots.wipe.left} | ${shots.wipe.right}`);

// the video export carries the transition frames
const videos = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const plain = await videoEngine.exportFramesVideo(store, { fps: 8, scale: 0.5, transition: 'none' });
  const fade = await videoEngine.exportFramesVideo(store, { fps: 8, scale: 0.5, transition: 'fade', steps: 4 });
  return { plainBytes: plain.bytes, fadeBytes: fade.bytes, plainMs: plain.ms, fadeMs: fade.ms };
});
check('فيديو بالانتقال أطول من القطع المباشر', videos.fadeMs > videos.plainMs, `${videos.plainMs}ms → ${videos.fadeMs}ms`);
check('فيديو الانتقال اتصدّر فعليًا', videos.fadeBytes > 1500, `${videos.fadeBytes} بايت`);

// the UI exposes the choice and the export uses it
await page.click('[data-btab="timeline"]');
await wait(700);
const ui = await page.evaluate(() => {
  const sel = document.querySelector('#tl-transition');
  return sel ? { exists: true, options: [...sel.options].map((o) => o.value) } : { exists: false };
});
check('شريط الخط الزمني فيه اختيار الانتقال', ui.exists && ui.options.includes('fade') && ui.options.includes('wipe'), ui.options?.join(','));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/680-transitions.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
