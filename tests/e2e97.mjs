// Phase 9b E2E: a track that starts later — real silence in the exported audio.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile97-')), protocolTimeout: 180000 });
const page = await browser.newPage();
// GitHub Pages serves static assets with a 10-minute cache; a live verification has
// to see the release that was just pushed, not the previous one.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const rate = 8000, n = rate * 3;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 440 * i) / rate) * 20000, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const src = 'data:audio/wav;base64,' + btoa(bin);
  store.setAudio({ src, name: 'later.wav', type: 'audio/wav', duration: 3000 });
  const id = store.audioTracks()[0].id;
  const r = store.setAudioEdits({ offsetMs: 1500 }, id);
  window.__pixexls.shell.openTimeline();
  await new Promise((res) => setTimeout(res, 400));
  return { ok: r.ok, offset: store.doc.audio.offsetMs, input: document.querySelector('[data-track-off]')?.value };
});
check('إزاحة البداية بتتخزن للمسار', setup.ok && setup.offset === 1500, `${setup.offset}ms`);
check('والخانة بتعرض الإزاحة بالثواني', setup.input === '1.5', setup.input);

// the offset is clamped to a sane range
const clamped = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const id = store.audioTracks()[0].id;
  store.setAudioEdits({ offsetMs: 999999 }, id);
  const high = store.audioTracks()[0].offsetMs;
  store.setAudioEdits({ offsetMs: -500 }, id);
  const low = store.audioTracks()[0].offsetMs;
  store.setAudioEdits({ offsetMs: 1500 }, id);
  return { high, low };
});
check('الإزاحة بتتقص بين ٠ و١٠ ثواني', clamped.high === 10000 && clamped.low === 0, JSON.stringify(clamped));

// MP4: the first 1.2s must be silence, then the tone
const mp4 = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  store.doc.width = 160; store.doc.height = 120;
  store.doc.frames = [];
  for (let i = 0; i < 4; i++) { store.addFrame(); store.setFrameDuration(i, 1000); }
  const r = await exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير MP4 بإزاحة شغال', mp4.ok === true, mp4.ok ? `${mp4.bytes} بايت` : `${mp4.reason}`);
if (mp4.ok) {
  fs.writeFileSync('/tmp/pixexls-offset.mp4', Buffer.from(mp4.b64, 'base64'));
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-i', '/tmp/pixexls-offset.mp4', '-ac', '1', '-ar', '8000', '-f', 's16le', '/tmp/pixexls-offset.pcm', '-y']);
  } catch (err) { /* handled by the checks below */ }
  const pcm = fs.existsSync('/tmp/pixexls-offset.pcm') ? fs.readFileSync('/tmp/pixexls-offset.pcm') : Buffer.alloc(0);
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const rms = (fromS, toS) => {
    const a = Math.floor(fromS * 8000), b = Math.min(samples.length, Math.floor(toS * 8000));
    let sum = 0, n = 0;
    for (let i = a; i < b; i++) { sum += samples[i] * samples[i]; n++; }
    return n ? Math.sqrt(sum / n) : 0;
  };
  const early = rms(0.1, 1.0);
  const late = rms(1.9, 2.8);
  check('أول الكليب صامت فعلًا (قبل الإزاحة)', early < 300, `rms ${Math.round(early)}`);
  check('وبعد الإزاحة الصوت مسموع', late > 2000, `rms ${Math.round(late)}`);
}

// the offset survives saving
const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { offset: round.audioTracks[0].offsetMs, mirror: round.audio?.offsetMs };
});
check('الإزاحة بتتحفظ مع المشروع', persisted.offset === 1500 && persisted.mirror === 1500, JSON.stringify(persisted));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1030-offset.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
