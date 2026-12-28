// Phase 8p E2E: a real soundtrack — attached to the timeline and mixed into the exports.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile88-')), protocolTimeout: 180000 });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the timeline has an audio row, empty by default
const row = await page.evaluate(() => {
  window.__pixexls.shell.openTimeline();
  return {
    pick: !!document.getElementById('tl-audio-pick'),
    name: document.getElementById('tl-audio-name')?.textContent.trim(),
    clearDisabled: document.querySelectorAll('[data-track-del]').length === 0
  };
});
check('الخط الزمني فيه صف صوت', row.pick === true, row.name || '');
check('من غير صوت: مفيش صف مسار ومكتوب «مفيش صوت»', row.clearDisabled === true && /مفيش صوت/.test(row.name), row.name || '');

// 2. a generated WAV tone becomes the project's soundtrack
const attached = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  // 1 second of 440Hz PCM WAV, built here so the test has real audio bytes
  const rate = 8000, seconds = 1, n = rate * seconds;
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
  const src = 'data:audio/wav;base64,' + btoa(bin);
  const r = store.setAudio({ src, name: 'tone.wav', type: 'audio/wav' });
  window.__wav = src;
  window.__pixexls.shell.renderBottom();
  return {
    ok: r.ok,
    name: store.doc.audio?.name,
    stored: (store.doc.audio?.src || '').startsWith('data:audio/wav'),
    uiName: document.querySelector('[data-track] .small-note')?.textContent.trim(),
    clearEnabled: document.querySelectorAll('[data-track-del]').length > 0
  };
});
check('ملف الصوت بيتخزن في المشروع', attached.ok && attached.stored, attached.name || '');
check('الصف بيعرض اسم الملف ويفعّل الشيل', /tone\.wav/.test(attached.uiName) && attached.clearEnabled, attached.uiName || '');

// 3. the audio survives a save/reload of the document model
const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { has: !!round.audio, name: round.audio?.name, framesHaveDuration: (round.frames || []).every((f) => typeof f.duration === 'number') };
});
check('الصوت بيتحفظ مع المشروع', persisted.has && persisted.name === 'tone.wav', String(persisted.name));
check('مدة كل إطار بتتحفظ كمان', persisted.framesHaveDuration === true, '');

// 4. the WebM export really carries an audio track
const webm = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  store.doc.width = 240; store.doc.height = 180;
  store.doc.frames = [];
  store.addFrame(); store.addFrame();
  const r = await videoEngine.exportFramesVideo(store, { fps: 8, scale: 0.5, perFrame: true });
  if (!r.ok) return { ok: false, reason: r.reason };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير WebM اشتغل مع الصوت', webm.ok === true, webm.ok ? `${webm.bytes} بايت` : webm.reason);
if (webm.ok) {
  fs.writeFileSync('/tmp/pixexls-audio.webm', Buffer.from(webm.b64, 'base64'));
  let streams = '';
  try {
    streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'csv=p=0', '/tmp/pixexls-audio.webm'], { encoding: 'utf8' }).trim().replace(/\n/g, ' | ');
  } catch (err) { streams = 'ffprobe-failed'; }
  check('الملف فيه مسار صوت حقيقي (opus)', /opus,audio/.test(streams), streams);
}

// 5. the MP4 export muxes the same audio as AAC
const mp4 = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  const r = await exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return { ok: true, bytes: r.bytes, b64: btoa(bin) };
});
check('تصدير MP4 اشتغل مع الصوت', mp4.ok === true, mp4.ok ? `${mp4.bytes} بايت` : `${mp4.reason} ${mp4.message || ''}`);
if (mp4.ok) {
  fs.writeFileSync('/tmp/pixexls-audio.mp4', Buffer.from(mp4.b64, 'base64'));
  let streams = '';
  try {
    streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'csv=p=0', '/tmp/pixexls-audio.mp4'], { encoding: 'utf8' }).trim().replace(/\n/g, ' | ');
  } catch (err) { streams = 'ffprobe-failed'; }
  check('الـMP4 فيه h264 + aac', /h264,video/.test(streams) && /aac,audio/.test(streams), streams);
}

// 6. removing the soundtrack really removes it
const removed = await page.evaluate(() => {
  const { store } = window.__pixexls;
  document.querySelector('[data-track-del]').click();
  return { audio: store.doc.audio, name: document.getElementById('tl-audio-name')?.textContent.trim() };
});
check('«شيل» بيمسح الصوت من المشروع', removed.audio === null && /مفيش صوت/.test(removed.name), String(removed.audio));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/940-audio.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
