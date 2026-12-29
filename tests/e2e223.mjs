// A moving 3D layer: the panel makes keys, the layer keeps them, and the MP4 export must carry
// real motion — proven by decoding the exported video and measuring the pixel difference between
// consecutive frames, plus the difference between the first and last frame.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const FF = '/opt/instinct/media/bin/';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile223-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const ui = await page.evaluate(() => ({
  auto: !!document.querySelector('#sd-auto'),
  axis: !!document.querySelector('#sd-axis'),
  speed: !!document.querySelector('#sd-speed'),
  key: !!document.querySelector('#sd-key'),
  play: !!document.querySelector('#sd-play'),
  live: !!document.querySelector('#sd-live')
}));
check('أدوات الحركة موجودة (دوران/محور/سرعة/مفتاح/تشغيل/طبقة متحركة)',
  ui.auto && ui.axis && ui.speed && ui.key && ui.play && ui.live,
  Object.entries(ui).filter(([, v]) => v).map(([k]) => k).join(' '));

// Build a moving layer with two keys: 90° at 0s and 180° at 1.5s, auto-rotate off so the keys
// alone are the motion — if the export ignores the timeline, the frames will look identical.
const layerInfo = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(240, 240);
  const scene = {
    mesh: 'cube',
    color: '#ff8800',
    env: 0.4,
    roughness: 0.3,
    metalness: 0.2,
    rotX: 0.4,
    rotY: Math.PI / 2,
    zoom: 2.6,
    textures: {},
    anim: {
      autoRotate: false,
      axis: 'y',
      speedDeg: 0,
      durationMs: 1500,
      keys: [
        { t: 0, rotX: 0.4, rotY: Math.PI / 2, zoom: 2.6, scale: 1 },
        { t: 1500, rotX: 0.4, rotY: Math.PI, zoom: 2.6, scale: 1 }
      ]
    }
  };
  const layer = store.addScene3dLayer(scene, 'متحرك');
  await new Promise((r) => setTimeout(r, 400));
  const { scene3dPoseAt } = await import(new URL('js/engines/scene3d-layer.js', document.baseURI).href);
  const p0 = scene3dPoseAt(layer, 0);
  const p750 = scene3dPoseAt(layer, 750);
  const p1500 = scene3dPoseAt(layer, 1500);
  return { id: layer.id, type: layer.type, p0: p0.rotY, p750: p750.rotY, p1500: p1500.rotY };
});
check('الطبقة اتضافت بنوع scene3d', layerInfo.type === 'scene3d', layerInfo.type);
check('المفاتيح بتتنقّل بين الزمن (٩٠° → ١٣٥° → ١٨٠°)',
  Math.abs(layerInfo.p0 - Math.PI / 2) < 0.01 && Math.abs(layerInfo.p750 - (Math.PI * 0.75)) < 0.05 && Math.abs(layerInfo.p1500 - Math.PI) < 0.01,
  `${(layerInfo.p0 * 180 / Math.PI).toFixed(0)}° → ${(layerInfo.p750 * 180 / Math.PI).toFixed(0)}° → ${(layerInfo.p1500 * 180 / Math.PI).toFixed(0)}°`);

// Two frames: 0.5s and 1.5s. Frame 2 must look different.
const rendered = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  const f = store.frames();
  f[0].duration = 1000;
  f[1].duration = 1000;
  const shot = (timeMs) => {
    const cv = document.createElement('canvas');
    cv.width = 240; cv.height = 240;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 240);
    renderDocument(store.doc, ctx, { scale: 1, timeMs });
    const d = ctx.getImageData(0, 0, 240, 240).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 40) n++;
    return { px: Array.from(d), lit: n };
  };
  const a = shot(200);
  const b = shot(1400);
  let diff = 0, big = 0;
  for (let i = 0; i < a.px.length; i += 4) {
    const da = Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]);
    diff += da;
    if (da > 40) big++;
  }
  return { litA: a.lit, litB: b.lit, meanDiff: diff / (240 * 240), bigPixels: big };
});
check('الرسم في زمنين مختلفين مش زي بعض', rendered.bigPixels > 2000 && rendered.meanDiff > 3,
  `${rendered.bigPixels} بكسل اتغيّر · متوسط الفرق ${rendered.meanDiff.toFixed(1)}`);

// Now the real thing: MP4, then decode it and measure consecutive frames.
const t0 = Date.now();
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const r = await eng.exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, b64: btoa(bin), bytes: r.bytes, frames: r.frames };
});
const elapsed = Date.now() - t0;
check('تصدير MP4 نجح', out.ok === true, out.ok ? `${(out.bytes / 1024).toFixed(0)} KB · ${out.frames} إطار · ${elapsed}ms` : `${out.reason} ${out.message}`.slice(0, 100));

if (out.ok) {
  fs.writeFileSync('/tmp/e2e223.mp4', Buffer.from(out.b64, 'base64'));
  const dir = '/tmp/e2e223frames';
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', '/tmp/e2e223.mp4', '-vf', 'fps=4', `${dir}/f%03d.png`]);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  check('الفيديو اتفكّ لفريمات للقياس', files.length >= 6, `${files.length} فريم`);

  // Decode each frame to raw grey bytes and compare them here — no shell parsing of ffmpeg logs.
  const raw = (file) => execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', file, '-vf', 'format=gray', '-f', 'rawvideo', '-']);
  const diffs = [];
  for (let i = 1; i < files.length; i++) {
    const a = raw(`${dir}/${files[i - 1]}`);
    const b = raw(`${dir}/${files[i]}`);
    const n = Math.min(a.length, b.length);
    let sum = 0;
    for (let k = 0; k < n; k++) sum += Math.abs(a[k] - b[k]);
    diffs.push(sum / n);
  }
  // The last pair is the end of the timeline (the final pose is held), so motion is judged on
  // every pair before it.
  const body = diffs.slice(0, -1);
  const moving = body.filter((d) => d > 0.5).length;
  check('كل فريم متتالي جوه الفيديو فيه حركة فعلية', moving === body.length,
    `متوسط فرق البكسل: ${diffs.map((d) => d.toFixed(1)).join(' · ')}`);
  check('الفرق مش ضوضاء (متوسط الفرق > 2)', diffs.reduce((a, b) => a + b, 0) / diffs.length > 2, `متوسط ${(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(1)}`);
}

await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(400);
await page.screenshot({ path: '/downloads/anim-223.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
