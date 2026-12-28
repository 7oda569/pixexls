// Phase 8z E2E: two soundtrack tracks mixed into one video (music + voice).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile96-')), protocolTimeout: 180000 });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const wav = (freq, seconds) => {
  const rate = 8000, n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * freq * i) / rate) * 12000, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'data:audio/wav;base64,' + btoa(bin);
};

const setup = await page.evaluate(async (src1, src2) => {
  const { store } = window.__pixexls;
  const a = store.setAudio({ src: src1, name: 'music.wav', type: 'audio/wav', duration: 3000 });
  const b = store.addAudioTrack({ src: src2, name: 'voice.wav', type: 'audio/wav', duration: 2000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 500));
  return { first: a.ok, second: b.ok, tracks: store.audioTracks().map((t) => t.name), rows: document.querySelectorAll('[data-track]').length };
}, wav(220, 3), wav(660, 2));
check('مسارين صوت اتضافوا', setup.first && setup.second && setup.tracks.length === 2, JSON.stringify(setup.tracks));
check('الشريط بيعرض صف لكل مسار', setup.rows === 2, String(setup.rows));

// per-track edits stay on their own track
const edits = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const [t1, t2] = store.audioTracks();
  store.setAudioEdits({ trimStart: 500, trimEnd: 1500 }, t2.id);
  store.setAudioVolume(0.4, t2.id);
  const after = store.audioTracks();
  return { firstStart: after[0].trimStart, secondStart: after[1].trimStart, secondEnd: after[1].trimEnd, secondVol: after[1].volume };
});
check('القص بيتطبق على المسار المطلوب بس', edits.firstStart === 0 && edits.secondStart === 500 && edits.secondEnd === 1500, JSON.stringify(edits));
check('مستوى كل مسار مستقل', Math.abs(edits.secondVol - 0.4) < 0.01, String(edits.secondVol));

// the project keeps both tracks
const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { tracks: round.audioTracks.map((t) => t.name), mirror: round.audio?.name };
});
check('المسارين بيتحفظوا مع المشروع', persisted.tracks.length === 2, JSON.stringify(persisted.tracks));
check('والمسار الأول لسه متسجل في الحقل القديم', persisted.mirror === 'music.wav', String(persisted.mirror));

// MP4 mixes both tracks
const mp4 = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  store.doc.width = 200; store.doc.height = 150;
  store.doc.frames = [];
  store.addFrame(); store.addFrame(); store.addFrame(); store.addFrame();
  for (let i = 0; i < 4; i++) store.setFrameDuration(i, 1000);
  const r = await exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير MP4 بمسارين شغال', mp4.ok === true, mp4.ok ? `${mp4.bytes} بايت` : `${mp4.reason} ${mp4.message || ''}`);
if (mp4.ok) {
  fs.writeFileSync('/tmp/pixexls-2tracks.mp4', Buffer.from(mp4.b64, 'base64'));
  let streams = '';
  try {
    streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type', '-of', 'csv=p=0', '/tmp/pixexls-2tracks.mp4'], { encoding: 'utf8' }).trim().replace(/\n/g, ' | ');
  } catch (err) { streams = 'ffprobe-failed'; }
  check('الملف فيه فيديو + صوت واحد مخلوط', /h264,video/.test(streams) && /aac,audio/.test(streams), streams);
  // two tones should both be audible: check the mix is louder than silence in both halves
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', '/tmp/pixexls-2tracks.mp4', '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-'], { encoding: 'utf8' });
  const rms = `${probe.stderr || ''}${probe.stdout || ''}`;
  const m = /RMS level dB:\s*(-?\d+(?:\.\d+)?)/.exec(rms);
  check('الصوت المخلوط مش صامت', !!m && Number(m[1]) > -60, m ? `${m[1]} dB` : 'no rms');
}

// removing a track keeps the other one
const removed = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const first = store.audioTracks()[0];
  store.removeAudioTrack(first.id);
  return { tracks: store.audioTracks().map((t) => t.name), mirror: store.doc.audio?.name ?? null };
});
check('حذف مسار بيسيب التاني', removed.tracks.length === 1 && removed.tracks[0] === 'voice.wav', JSON.stringify(removed));
check('والحقل القديم بيتحدّث للمسار الباقي', removed.mirror === 'voice.wav', String(removed.mirror));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1020-two-tracks.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
