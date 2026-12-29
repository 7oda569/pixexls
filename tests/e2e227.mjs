// Keyframes on an ordinary layer (a text layer here, nothing 3D): the keys must be addable with
// one tap, must survive the snapshot and undo/redo, and the layer must actually move inside the
// exported MP4 — measured by the centroid of the lit pixels, frame by frame.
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

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile227-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

// A text layer on a 300x200 canvas, two frames of 1s each.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(300, 200);
  // Black page: the measurement is the centroid of the lit pixels, so the text has to be the only
  // bright thing on it.
  store.doc.background = 'color';
  store.doc.backgroundColor = '#000000';
  const t = store.addLayer('text', { name: 'متحرك', text: 'حركة' });
  store.updateLayer(t.id, { size: 46, color: '#ffffff', x: 20, y: 70 }, { label: 't', coalesce: false });
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  store.frames()[0].duration = 1000;
  store.frames()[1].duration = 1000;
  store.activeFrame = 0;
  window.__pixexls.shell.openTimeline();
  return { id: t.id, frames: store.frames().length, timelineOpen: !!document.querySelector('#tl-key') };
});
check('طبقة نص + إطارين جاهزين والتايم لاين مفتوح', setup.frames === 2 && setup.timelineOpen === true, `${setup.frames} إطار · timeline=${setup.timelineOpen}`);

// Key it at frame 1 (t=0) from the timeline button, move it, then key at frame 2 (t=1000).
const keyed = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const btn = document.querySelector('#tl-key');
  const clear = document.querySelector('#tl-key-clear');
  if (!btn) return { ok: false, reason: 'noButton' };
  store.selectLayer?.(id);
  store.doc.activeLayerId = id;
  btn.click();
  const first = store.layerKeyInfo(id);
  // Pick the moment first (the switch re-renders the timeline), then move, then key.
  document.querySelector('[data-frame="1"]')?.click();
  await new Promise((r) => setTimeout(r, 300));
  store.updateLayer(id, { x: 170 }, { label: 'move', coalesce: false });
  const btn2 = document.querySelector('#tl-key');
  btn2.click();
  const info = store.layerKeyInfo(id);
  const L = store.doc.layers.find((l) => l.id === id);
  return { ok: true, first, info, hasClear: !!clear, keys: L ? L.keys.map((k) => ({ t: k.t, x: k.x })) : null, layerX: L ? L.x : null, note: document.querySelector('#tl-key-note')?.textContent || '' };
}, setup.id);
check('زرار «مفتاح للطبقة» موجود وشغال بإصبع واحد', keyed.ok === true && keyed.first.count === 1, keyed.first ? `${keyed.first.count} مفتاح` : '');
check('مفتاحين على زمنين مختلفين (0 و1000ms)', keyed.info.count === 2 && keyed.info.keys.join(',') === '0,1000', `${JSON.stringify(keyed.info.keys)} · keys=${JSON.stringify(keyed.keys)} · layerX=${keyed.layerX}`);
check('السطر بيعرض المفاتيح بأزمنتها', /0\.00s/.test(keyed.note) && /1\.00s/.test(keyed.note), keyed.note.slice(0, 70));

// The layer must be at a different place at the two moments.
const moved = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const centroid = (timeMs) => {
    const cv = document.createElement('canvas');
    cv.width = 300; cv.height = 200;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 300, 200);
    renderDocument(store.doc, ctx, { scale: 1, timeMs });
    const d = ctx.getImageData(0, 0, 300, 200).data;
    let n = 0, sx = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 90) { n++; sx += (i / 4) % 300; }
    }
    return n ? sx / n : -1;
  };
  const layer = store.doc.layers.find((l) => l.id === id);
  return { t0: centroid(0), t500: centroid(500), t1000: centroid(1000), keys: layer.keys.length };
}, setup.id);
check('الطبقة في مكان مختلف في اللحظتين', Math.abs(moved.t1000 - moved.t0) > 80,
  `مركز النص: ${moved.t0.toFixed(0)}px → ${moved.t500.toFixed(0)}px → ${moved.t1000.toFixed(0)}px`);
check('الوسط بين المفتاحين (تنقّل مش قفزة)', moved.t500 > moved.t0 + 20 && moved.t500 < moved.t1000 - 20, `${moved.t500.toFixed(0)}px`);

// Every layer type takes a key, not only text.
const allTypes = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { layerPoseAt } = await import(new URL('js/engines/keyframe-engine.js', document.baseURI).href);
  const made = [];
  const shape = store.addLayer('shape', { name: 'شكل', shape: 'rect' });
  store.updateLayer(shape.id, { x: 10, y: 10, w: 60, h: 60, fill: '#22cc88' }, { label: 's', coalesce: false });
  const scene = store.addScene3dLayer({ mesh: 'cube', color: '#ffffff', textures: {}, anim: { autoRotate: false, speedDeg: 0, keys: [] } }, 'مجسم');
  const cv = document.createElement('canvas'); cv.width = 20; cv.height = 20;
  cv.getContext('2d').fillRect(0, 0, 20, 20);
  const img = store.addImageLayer(cv.toDataURL(), 20, 20, 'صورة');
  for (const layer of [shape, scene, img]) {
    if (!layer) { made.push({ type: 'missing', ok: false }); continue; }
    store.addLayerKey(layer.id, 0);
    store.updateLayer(layer.id, { x: 120, rotation: 30 }, { label: 'mv', coalesce: false });
    store.addLayerKey(layer.id, 800);
    const live = store.doc.layers.find((l) => l.id === layer.id);
    const a = layerPoseAt(live, 0);
    const b = layerPoseAt(live, 800);
    made.push({ type: layer.type, ok: Math.abs(b.x - a.x) > 1, from: a.x, to: b.x });
  }
  return made;
});
check('الشكل والصورة والمجسم 3D كلهم بيقبلوا مفاتيح',
  allTypes.length === 3 && allTypes.every((t) => t.ok),
  allTypes.map((t) => `${t.type}: ${t.from}→${t.to}`).join(' · '));

// Persistence: snapshot + undo/redo.
const persist = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  const back = snap.layers.find((l) => l.id === id);
  store.undo();
  const afterUndo = (store.doc.layers.find((l) => l.id === id)?.keys || []).length;
  store.redo();
  const afterRedo = (store.doc.layers.find((l) => l.id === id)?.keys || []).length;
  return { snap: back ? back.keys.length : -1, afterUndo, afterRedo };
}, setup.id);
check('المفاتيح عاشت في الـsnapshot', persist.snap === 2, `${persist.snap} مفتاح`);
check('المفاتيح عاشت بعد undo/redo', persist.afterRedo === 2, `undo: ${persist.afterUndo} · redo: ${persist.afterRedo}`);

// The proof that matters: the exported video moves.
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const r = await eng.exportFramesMp4(store, { scale: 1, crf: 20 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, b64: btoa(bin), bytes: r.bytes, frames: r.frames };
});
check('تصدير MP4 نجح', out.ok === true, out.ok ? `${(out.bytes / 1024).toFixed(0)} KB · ${out.frames} إطار` : `${out.reason}`);

if (out.ok) {
  fs.writeFileSync('/tmp/e2e227.mp4', Buffer.from(out.b64, 'base64'));
  const dir = '/tmp/e2e227frames';
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', '/tmp/e2e227.mp4', '-vf', 'fps=4', `${dir}/f%03d.png`]);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  const centroidOf = (file) => {
    const raw = execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', file, '-vf', 'format=gray', '-f', 'rawvideo', '-']);
    let n = 0, sx = 0;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] > 90) { n++; sx += i % 300; }
    }
    return n ? sx / n : -1;
  };
  const xs = files.map((f) => centroidOf(`${dir}/${f}`));
  const first = xs[0];
  const last = xs[xs.length - 1];
  const steps = xs.slice(1).map((x, i) => Math.abs(x - xs[i]));
  check('النص بيتحرك جوه الفيديو (مركز البكسل المضيء)', Math.abs(last - first) > 80,
    `${first.toFixed(0)}px → ${last.toFixed(0)}px عبر ${files.length} فريم`);
  // Motion runs from the first key to the last (0 → 1s); after the last key the pose is held, which
  // is the correct behaviour and is checked separately instead of being called "movement".
  const movingPhase = steps.slice(0, 4);
  const holdPhase = steps.slice(4);
  check('كل فريم متتالي فيه حركة لحد آخر مفتاح', movingPhase.every((d) => d > 0.5),
    `خطوات: ${steps.map((d) => d.toFixed(1)).join(' · ')}`);
  check('بعد آخر مفتاح الحركة بتثبت (مش بتكمل غلط)', holdPhase.every((d) => d < 0.5),
    `ثبات: ${holdPhase.map((d) => d.toFixed(1)).join(' · ')}`);
}

await page.evaluate(() => { document.querySelector('#tl-key')?.scrollIntoView({ block: 'center' }); });
await wait(400);
await page.screenshot({ path: '/downloads/timeline-keys-227.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
