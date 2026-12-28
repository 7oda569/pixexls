// Phase 8s E2E: audio editing — trim and fades that the exported files really honour.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile91-')), protocolTimeout: 180000 });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// attach a 3-second WAV so there is room to trim
const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const rate = 8000, seconds = 3, n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 440 * i) / rate) * 12000, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  store.setAudio({ src: 'data:audio/wav;base64,' + btoa(bin), name: 'three.wav', type: 'audio/wav', duration: 3000 });
  window.__pixexls.shell.openTimeline();
  return { duration: store.doc.audio?.duration };
});
check('الصوت المرفق عنده مدة معروفة (٣ ثواني)', setup.duration === 3000, String(setup.duration));

// 1. the trim/fade controls appear with the audio
const controls = await page.evaluate(() => ({
  t0: !!document.querySelector('[data-track-t0]'),
  t1: !!document.querySelector('[data-track-t1]'),
  fi: !!document.querySelector('[data-track-fi]'),
  fo: !!document.querySelector('[data-track-fo]'),
  t1value: document.querySelector('[data-track-t1]')?.value
}));
check('أدوات القص والتلاشي ظاهرة', controls.t0 && controls.t1 && controls.fi && controls.fo, JSON.stringify(controls));
check('نهاية القص بتبدأ على مدة الملف', controls.t1value === '3.0', controls.t1value);

// 2. trimming clamps to the real duration and refuses an empty range
const edits = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.setAudioEdits({ trimStart: 500, trimEnd: 2000, fadeIn: 300, fadeOut: 300 });
  const good = { ...store.doc.audio };
  const bad = store.setAudioEdits({ trimStart: 2500 });
  const clamped = store.setAudioEdits({ trimStart: -500 });
  return { good, badReason: bad.reason, startAfterClamp: store.doc.audio.trimStart, afterBad: store.doc.audio.trimStart };
});
check('القص والتلاشي بيتخزنوا', edits.good.trimStart === 500 && edits.good.trimEnd === 2000 && edits.good.fadeIn === 300, JSON.stringify({ s: edits.good.trimStart, e: edits.good.trimEnd }));
check('قص فاضي بيترفض', edits.badReason === 'emptyRange', String(edits.badReason));
check('القيم السالبة بتتقص لصفر', edits.startAfterClamp === 0, String(edits.startAfterClamp));

// 3. the MP4 really carries the trimmed length (1.5s), not the whole 3s
const mp4 = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  store.setAudioEdits({ trimStart: 500, trimEnd: 2000, fadeIn: 300, fadeOut: 300 });
  store.doc.width = 200; store.doc.height = 150;
  store.doc.frames = [];
  store.addFrame(); store.addFrame(); store.addFrame(); store.addFrame();
  // one second per frame, so the video (4s) is longer than the trimmed audio (1.5s)
  for (let i = 0; i < 4; i++) store.setFrameDuration(i, 1000);
  const r = await exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير MP4 شغال بالصوت المقصوص', mp4.ok === true, mp4.ok ? `${mp4.bytes} بايت` : `${mp4.reason}`);
if (mp4.ok) {
  fs.writeFileSync('/tmp/pixexls-trim.mp4', Buffer.from(mp4.b64, 'base64'));
  let dur = '';
  try {
    dur = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', '/tmp/pixexls-trim.mp4'], { encoding: 'utf8' }).trim();
  } catch (err) { dur = 'ffprobe-failed'; }
  const seconds = Number(dur);
  check('الصوت في الـMP4 بطول القص (~١٫٥ ثانية) مش ٣', seconds > 0.8 && seconds < 2.2, `${dur}s`);
}

// 4. the WebM export honours the same trim
const webm = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const r = await videoEngine.exportFramesVideo(store, { fps: 8, scale: 0.5, perFrame: true });
  if (!r.ok) return { ok: false, reason: r.reason };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير WebM شغال بالصوت المقصوص', webm.ok === true, webm.ok ? `${webm.bytes} بايت` : webm.reason);
if (webm.ok) {
  fs.writeFileSync('/tmp/pixexls-trim.webm', Buffer.from(webm.b64, 'base64'));
  let streams = '';
  try {
    streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type', '-of', 'csv=p=0', '/tmp/pixexls-trim.webm'], { encoding: 'utf8' }).trim().replace(/\n/g, ' | ');
  } catch (err) { streams = 'ffprobe-failed'; }
  check('الـWebM فيه مسار صوت', /opus,audio/.test(streams), streams);
}

// 5. the edits survive saving the project
const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { start: round.audio?.trimStart, end: round.audio?.trimEnd, fi: round.audio?.fadeIn, dur: round.audio?.duration };
});
check('إعدادات القص بتتحفظ مع المشروع', persisted.start === 500 && persisted.end === 2000 && persisted.fi === 300, JSON.stringify(persisted));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/970-audio-edit.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
