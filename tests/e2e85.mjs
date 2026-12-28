// Phase 8m E2E: real MP4 export through ffmpeg.wasm (H.264 in an MP4 container).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile85-')), protocolTimeout: 180000 });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const btn = await page.evaluate(() => {
  window.__pixexls.shell.openTimeline();
  const b = document.getElementById('tl-mp4');
  return b ? { exists: true, disabled: b.disabled, text: b.textContent.trim() } : { exists: false };
});
check('تاب الخط الزمني فيه زرار MP4', btn.exists && !btn.disabled, btn.text || '');

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  store.doc.width = 320; store.doc.height = 240;
  store.doc.background = 'color'; store.doc.backgroundColor = '#101820';
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  store.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 80, h: 60, fill: '#22d3ee' });
  store.doc.frames = [];
  store.addFrame(); store.addFrame(); store.addFrame();
  for (let i = 0; i < 3; i++) {
    store.applyFrame(i);
    store.updateLayer(store.doc.layers[0].id, { x: 10 + i * 60 }, { label: 'move' });
    store.saveCurrentFrame();
  }
  store.applyFrame(0);
  const t0 = Date.now();
  const r = await exportFramesMp4(store, { scale: 1 });
  const ms = Date.now() - t0;
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message, ms };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, frames: r.frames, w: r.width, h: r.height, ms, b64: btoa(bin) };
});
check('المحرّك اشتغل وطلع ملف', out.ok === true, out.ok ? `${out.bytes} بايت في ${out.ms}ms` : `${out.reason}: ${out.message || ''}`);
if (out.ok) {
  fs.writeFileSync('/tmp/pixexls-mp4-test.mp4', Buffer.from(out.b64, 'base64'));
  const head = fs.readFileSync('/tmp/pixexls-mp4-test.mp4').subarray(4, 12).toString();
  check('الملف MP4 حقيقي (ftyp)', /ftyp/.test(head), head);
  let probe = '';
  try {
    probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,nb_frames', '-of', 'csv=p=0', '/tmp/pixexls-mp4-test.mp4'], { encoding: 'utf8' }).trim();
  } catch (err) { probe = 'ffprobe-failed'; }
  check('ffprobe بيقراه H.264 بمقاس صح', /^h264,320,240/.test(probe), probe);
  // decode one frame and confirm it is the design, not black
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-i', '/tmp/pixexls-mp4-test.mp4', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '/tmp/px-mp4-f0.raw', '-y']);
    const d = fs.readFileSync('/tmp/px-mp4-f0.raw');
    const i = (40 * 320 + 40) * 3;
    const px = [d[i], d[i + 1], d[i + 2]];
    check('أول إطار فيه الرسم فعلًا', px[2] > 120 || px[1] > 120, JSON.stringify(px));
  } catch (err) {
    check('أول إطار فيه الرسم فعلًا', false, String(err.message).slice(0, 60));
  }
}

// the button path: it reports progress and finishes with a real note
const clicked = await page.evaluate(() => new Promise((res) => {
  const note = document.getElementById('tl-video-note');
  document.getElementById('tl-mp4').click();
  const seen = new Set();
  const iv = setInterval(() => { if (note) seen.add(note.textContent.trim().slice(0, 24)); }, 300);
  setTimeout(() => { clearInterval(iv); res({ note: (note?.textContent || '').trim(), states: [...seen] }); }, 45000);
}));
check('الزرار بيكمل ويقول النتيجة', /MP4/.test(clicked.note) && /KB/.test(clicked.note), clicked.note.slice(0, 50));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/910-mp4.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
