// Timeline, second pass: the keys show up on the track (tap a dot to move the playhead, long press
// to delete that one key), each key has its own easing (including a custom cubic-bezier), and
// brightness/contrast/saturation can be keyed too. The easing has to change the CURVE, not just be
// stored: the same layer is measured at mid-time under two different curves.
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

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile228-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('dialog', async (d) => { await d.accept('0.1,0.9,0.2,1'); });
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(300, 200);
  store.doc.background = 'color';
  store.doc.backgroundColor = '#000000';
  const t = store.addLayer('shape', { name: 'مربع', shape: 'rect' });
  store.updateLayer(t.id, { x: 10, y: 60, w: 60, h: 60, fill: '#ffffff' }, { label: 'a', coalesce: false });
  store.doc.frames = [];
  store.addFrame();
  store.frames()[0].duration = 1000;
  store.activeFrame = 0;
  window.__pixexls.shell.openTimeline();
  return { id: t.id, timelineOpen: !!document.querySelector('#tl-keytrack') };
});
check('التراك بيظهر في التايم لاين', setup.timelineOpen === true);

// Two keys, second one with ease-in, plus a custom-bezier key on a third moment.
const keys = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  store.doc.activeLayerId = id;
  store.setKeyTime(0);
  document.querySelector('#tl-key').click();
  store.setKeyTime(1000);
  store.updateLayer(id, { x: 220 }, { label: 'mv', coalesce: false });
  const easeSel = document.querySelector('#tl-key-ease');
  easeSel.value = 'ease-in';
  document.querySelector('#tl-key').click();
  const info = store.layerKeyInfo(id);
  const dots = [...document.querySelectorAll('.tl-keydot')].map((d) => ({ t: d.dataset.keyt, cls: d.className }));
  return { info, dots, count: info.count };
}, setup.id);
check('المفاتيح بتظهر نقط على التراك', keys.dots.length === 2, JSON.stringify(keys.dots));
check('شكل النقطة بيتغيّر حسب المنحنى (خطي vs دخول ناعم)', /dot-round/.test(keys.dots[0].cls) && /dot-square/.test(keys.dots[1].cls),
  `${keys.dots[0].cls} · ${keys.dots[1].cls}`);
check('الإيزنج اتخزن مع المفتاح', keys.info.eases.join(',') === 'linear,ease-in', keys.info.eases.join(','));

// Tapping a dot moves the playhead onto it.
const tap = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.setKeyTime(0);
  document.querySelectorAll('.tl-keydot')[1].click();
  return { keyTime: store.keyTimeMs, label: document.querySelector('#tl-keytime')?.textContent || '' };
});
check('الضغط على نقطة بينقّل الزمن عليها', tap.keyTime === 1000, `${tap.keyTime}ms · ${tap.label}`);

// The easing must change the curve, not just sit in the data: same keys, two curves, mid-time.
const curve = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const layer = store.doc.layers.find((l) => l.id === id);
  const centroid = (timeMs) => {
    const cv = document.createElement('canvas');
    cv.width = 300; cv.height = 200;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 300, 200);
    renderDocument(store.doc, ctx, { scale: 1, timeMs });
    const d = ctx.getImageData(0, 0, 300, 200).data;
    let n = 0, sx = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i] > 90) { n++; sx += (i / 4) % 300; } }
    return n ? sx / n : -1;
  };
  const setEase = (ease, bezier) => { layer.keys[0].ease = ease; if (bezier) layer.keys[0].bezier = bezier; };
  setEase('linear');
  const linear = centroid(500);
  setEase('ease-in');
  const easeIn = centroid(500);
  setEase('bezier', [0.1, 0.9, 0.2, 1]);
  const bezier = centroid(500);
  setEase('ease-out');
  const easeOut = centroid(500);
  layer.keys[0].ease = 'linear';
  return { linear, easeIn, easeOut, bezier };
}, setup.id);
check('«دخول ناعم» بيعمل منحنى مختلف عن الخطي', Math.abs(curve.easeIn - curve.linear) > 5,
  `عند 0.5ث: خطي ${curve.linear.toFixed(0)}px · دخول ناعم ${curve.easeIn.toFixed(0)}px`);
check('«خروج ناعم» في الاتجاه التاني', curve.easeOut > curve.linear + 5 && curve.easeIn < curve.linear,
  `خطي ${curve.linear.toFixed(0)} · دخول ${curve.easeIn.toFixed(0)} · خروج ${curve.easeOut.toFixed(0)}`);
check('المنحنى المخصّص (bezier) شغال كمان', Math.abs(curve.bezier - curve.linear) > 5 && Math.abs(curve.bezier - curve.easeIn) > 1,
  `bezier ${curve.bezier.toFixed(0)}px`);

// Filter keys: brightness must change the pixels over time.
const filter = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const layer = store.doc.layers.find((l) => l.id === id);
  layer.keys = [
    { t: 0, x: 10, y: 60, rotation: 0, opacity: 1, scaleX: 1, scaleY: 1, brightness: 0, contrast: 0, saturation: 0, ease: 'linear' },
    { t: 1000, x: 10, y: 60, rotation: 0, opacity: 1, scaleX: 1, scaleY: 1, brightness: -90, contrast: 0, saturation: 0, ease: 'linear' }
  ];
  const brightnessAt = (timeMs) => {
    const cv = document.createElement('canvas');
    cv.width = 300; cv.height = 200;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 300, 200);
    renderDocument(store.doc, ctx, { scale: 1, timeMs });
    const d = ctx.getImageData(0, 0, 300, 200).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i] > 5) { sum += d[i]; n++; } }
    return n ? sum / n : 0;
  };
  return { at0: brightnessAt(0), at500: brightnessAt(500), at1000: brightnessAt(1000) };
}, setup.id);
check('مفتاح السطوع بيغمّق الطبقة مع الوقت', filter.at1000 < filter.at0 - 20 && filter.at500 < filter.at0 && filter.at500 > filter.at1000,
  `سطوع البكسل: ${filter.at0.toFixed(0)} → ${filter.at500.toFixed(0)} → ${filter.at1000.toFixed(0)}`);

// Long press deletes one key, and only that one.
const del = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.layerKeyInfo().count;
  const dot = document.querySelectorAll('.tl-keydot')[1];
  dot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
  await new Promise((r) => setTimeout(r, 700));
  const after = store.layerKeyInfo().count;
  const times = store.layerKeyInfo().keys;
  return { before, after, times };
});
check('الضغط الطويل بيحذف المفتاح ده لوحده', del.before === 2 && del.after === 1, `${del.before} → ${del.after} · ${JSON.stringify(del.times)}`);

// The proof that matters: the SAME timeline exported twice, once linear and once ease-in, must put
// the layer in a different place at the same moment inside the finished video.
const videos = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const layer = store.doc.layers.find((l) => l.type === 'shape');
  const setKeys = (ease) => {
    layer.keys = [
      { t: 0, x: 10, y: 60, rotation: 0, opacity: 1, scaleX: 1, scaleY: 1, brightness: 0, contrast: 0, saturation: 0, ease },
      { t: 2000, x: 220, y: 60, rotation: 0, opacity: 1, scaleX: 1, scaleY: 1, brightness: 0, contrast: 0, saturation: 0, ease: 'linear' }
    ];
  };
  store.doc.frames[0].duration = 2000;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const grab = async () => {
    const r = await eng.exportFramesMp4(store, { scale: 1, crf: 20 });
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { b64: btoa(bin), bytes: r.bytes };
  };
  setKeys('linear');
  const linear = await grab();
  setKeys('ease-in');
  const easeIn = await grab();
  return { linear, easeIn };
});
check('تصدير MP4 نجح بعد كل ده', !!videos.linear && !!videos.easeIn,
  videos.linear ? `${(videos.linear.bytes / 1024).toFixed(0)} KB · ${(videos.easeIn.bytes / 1024).toFixed(0)} KB` : 'فشل');

if (videos.linear && videos.easeIn) {
  const midOf = (b64, tag) => {
    const file = `/tmp/e2e228-${tag}.mp4`;
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    const dir = `/tmp/e2e228-${tag}`;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=4', `${dir}/f%03d.png`]);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    const centroidOf = (f) => {
      const raw = execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', f, '-vf', 'format=gray', '-f', 'rawvideo', '-']);
      let n = 0, sx = 0;
      for (let i = 0; i < raw.length; i++) if (raw[i] > 90) { n++; sx += i % 300; }
      return n ? sx / n : -1;
    };
    const xs = files.map((f) => centroidOf(`${dir}/${f}`));
    return { xs, mid: xs[Math.floor(xs.length / 2)] };
  };
  const lin = midOf(videos.linear.b64, 'linear');
  const ein = midOf(videos.easeIn.b64, 'easein');
  check('الطبقة بتتحرك جوه الفيديو', Math.abs(lin.xs[lin.xs.length - 1] - lin.xs[0]) > 60,
    `${lin.xs[0].toFixed(0)}px → ${lin.xs[lin.xs.length - 1].toFixed(0)}px`);
  check('الإيزنج بيغيّر مكان الطبقة في منتصف الفيديو (مش مخزّن وبس)', Math.abs(lin.mid - ein.mid) > 8,
    `منتصف الفيديو: خطي ${lin.mid.toFixed(0)}px · دخول ناعم ${ein.mid.toFixed(0)}px`);
}

await page.evaluate(() => { document.querySelector('#tl-keytrack')?.scrollIntoView({ block: 'center' }); });
await wait(300);
await page.screenshot({ path: '/downloads/keytrack-228.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
