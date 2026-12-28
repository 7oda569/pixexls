// Phase 8i E2E: animated GIF export — real GIF89a bytes, verified frame by frame.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile81-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the timeline offers a GIF button and it is enabled with one frame
const btn = await page.evaluate(() => {
  window.__pixexls.shell.openTimeline();
  const b = document.getElementById('tl-gif');
  return b ? { exists: true, disabled: b.disabled, text: b.textContent.trim() } : { exists: false };
});
check('تاب الخط الزمني فيه زرار «GIF متحرك»', btn.exists && !btn.disabled, btn.text || '');

// 2. two frames with a shape that moves, then real GIF bytes
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesGif } = await import(new URL('js/engines/gif-engine.js', location.href).href);
  store.doc.width = 64; store.doc.height = 64;
  store.doc.background = 'color'; store.doc.backgroundColor = '#ff0000';
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  store.addLayer('shape', { shape: 'rect', x: 4, y: 4, w: 28, h: 28, fill: '#00ff00' });
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  store.applyFrame(1);
  store.updateLayer(store.doc.layers[0].id, { x: 30, y: 30 }, { label: 'move' });
  store.saveCurrentFrame();
  store.applyFrame(0);
  store.setFrameDuration(0, 400);
  const r = await exportFramesGif(store, { scale: 1 });
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: r.ok, bytes: r.bytes, frames: r.frames, colors: r.colors, w: r.width, h: r.height, b64: btoa(bin) };
});
fs.writeFileSync('/tmp/pixexls-gif-test.gif', Buffer.from(out.b64, 'base64'));
check('GIF اتكتب فعلًا وبيبدأ بـ GIF89a', fs.readFileSync('/tmp/pixexls-gif-test.gif').subarray(0, 6).toString() === 'GIF89a', `${out.bytes} بايت`);
check('المقاس والإطارات صح', out.w === 64 && out.h === 64 && out.frames === 2, `${out.w}×${out.h} · ${out.frames}`);

// 3. an independent decoder (ffmpeg) reads the same two frames
let probe = '';
try {
  probe = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,nb_read_frames,width,height', '-of', 'csv=p=0', '/tmp/pixexls-gif-test.gif'], { encoding: 'utf8' }).trim();
} catch (err) { probe = 'ffprobe-failed'; }
check('ffmpeg بيقرأ الـGIF كإطارين', probe === 'gif,64,64,2', probe);

// 4. the pixels are the design, not noise: frame 0 has green top-left, frame 1 does not
const px = await page.evaluate(async () => {
  const res = await fetch(location.href.replace(/index\.html.*$/, '') + '__none__').catch(() => null);
  return !!res;
});
void px;
let pixels = { f0: [0, 0, 0], f1: [0, 0, 0] };
try {
  execFileSync('ffmpeg', ['-v', 'error', '-i', '/tmp/pixexls-gif-test.gif', '-vf', 'select=eq(n\\,0)', '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '/tmp/px-f0.raw', '-y']);
  execFileSync('ffmpeg', ['-v', 'error', '-i', '/tmp/pixexls-gif-test.gif', '-vf', 'select=eq(n\\,1)', '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '/tmp/px-f1.raw', '-y']);
  const at = (f, x, y) => { const d = fs.readFileSync(f); const i = (y * 64 + x) * 3; return [d[i], d[i + 1], d[i + 2]]; };
  pixels = { f0: at('/tmp/px-f0.raw', 10, 10), f1: at('/tmp/px-f1.raw', 10, 10) };
} catch (err) { pixels = { f0: [-1], f1: [-1] }; }
check('الإطار الأول فيه المستطيل الأخضر مكانه', pixels.f0[1] > 200 && pixels.f0[0] < 60, JSON.stringify(pixels.f0));
check('الإطار التاني المستطيل اتحرك منه', pixels.f1[0] > 200 && pixels.f1[1] < 60, JSON.stringify(pixels.f1));

// 5. the button really exports (note text + no crash)
await page.evaluate(() => { window.__dl = 0; });
const clicked = await page.evaluate(() => new Promise((res) => {
  const note = document.getElementById('tl-video-note');
  document.getElementById('tl-gif').click();
  setTimeout(() => res({ note: (note?.textContent || '').trim() }), 2500);
}));
check('الزرار بيكتب الملف ويقول الحجم', /GIF/.test(clicked.note) && /KB/.test(clicked.note), clicked.note.slice(0, 40));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/870-gif.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
