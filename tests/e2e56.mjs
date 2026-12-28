import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6m E2E: real video export from the timeline (canvas + MediaRecorder → WebM).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile56-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const a = store.addLayer('shape');
  store.updateLayer(a.id, { x: 80, y: 300, w: 160, h: 160, fill: '#8b5cf6' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(a.id, { x: 700 }, { coalesce: false });
  store.saveCurrentFrame();
  store.addFrame();
  store.updateLayer(a.id, { x: 400, y: 100, fill: '#22d3ee' }, { coalesce: false });
  store.saveCurrentFrame();
  store.addFrame();
  store.updateLayer(a.id, { x: 200, y: 600, fill: '#f59e0b' }, { coalesce: false });
  store.saveCurrentFrame();
  return { frames: store.frames().length, w: store.doc.width, h: store.doc.height };
});
check('٤ إطارات جاهزة للتصدير', setup.frames === 4, `${setup.frames} إطار · ${setup.w}×${setup.h}`);

const support = await page.evaluate(() => {
  const { store } = window.__pixexls;
  return { capture: typeof HTMLCanvasElement.prototype.captureStream === 'function', mime: typeof MediaRecorder !== 'undefined' ? MediaRecorder.isTypeSupported('video/webm;codecs=vp9') || MediaRecorder.isTypeSupported('video/webm') : false };
});
check('المتصفح بيدعم تسجيل الـcanvas', support.capture && support.mime, JSON.stringify(support));

await page.click('[data-btab="timeline"]');
await wait(700);
const btn = await page.evaluate(() => {
  const b = document.querySelector('#tl-video');
  return b ? { exists: true, disabled: b.disabled, text: b.textContent.trim() } : { exists: false };
});
check('زر تصدير الفيديو موجود وشغال', btn.exists && !btn.disabled, JSON.stringify(btn));

const shot = await page.evaluate(async () => {
  const { exportFramesVideo } = window.__pixexls.videoEngine;
  const { store } = window.__pixexls;
  const seen = [];
  const r = await exportFramesVideo(store, { fps: 8, scale: 1, onProgress: (i, t) => seen.push(`${i}/${t}`) });
  return { ok: r.ok, mime: r.mime, bytes: r.bytes, frames: r.frames, width: r.width, height: r.height, ms: r.ms, progress: seen };
});
check('التصدير طلّع ملف فيديو فعلي', shot.ok && shot.bytes > 2000, `${shot.bytes} بايت · ${shot.mime}`);
check('الفيديو بنفس مقاس المستند', shot.width === setup.w && shot.height === setup.h, `${shot.width}×${shot.height}`);
check('كل الإطارات دخلت الفيديو (تقدّم ١→٤)', shot.progress.length === 4 && shot.progress[0] === '1/4' && shot.progress[3] === '4/4', shot.progress.join(' '));

const head = await page.evaluate(async () => {
  const { exportFramesVideo } = window.__pixexls.videoEngine;
  const { store } = window.__pixexls;
  const r = await exportFramesVideo(store, { fps: 8, scale: 0.5 });
  const buf = new Uint8Array(await r.blob.slice(0, 4).arrayBuffer());
  return { bytes: r.bytes, magic: [...buf].map((b) => b.toString(16)).join(''), w: r.width, h: r.height };
});
check('الملف WebM حقيقي (توقيع الملف صح)', head.magic === '1a45dfa3', head.magic);
check('التحجيم النصفي بيغيّر مقاس الفيديو', head.w === Math.round(setup.w * 0.5) && head.h === Math.round(setup.h * 0.5), `${head.w}×${head.h}`);

// the button itself downloads through the real path
const clicked = await page.evaluate(async () => {
  let downloaded = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { downloaded = this.download || ''; };
  document.querySelector('#tl-video').click();
  await new Promise((r) => setTimeout(r, 6000));
  HTMLAnchorElement.prototype.click = orig;
  const note = document.querySelector('#tl-video-note')?.textContent || '';
  return { downloaded, note };
});
check('الزر بينزّل ملف .webm', /\.webm$/.test(clicked.downloaded || ''), clicked.downloaded);
check('ملاحظة اللوحة بتقول النتيجة', /KB|WebM/.test(clicked.note), clicked.note);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/610-video.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
