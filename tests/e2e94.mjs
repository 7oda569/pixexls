import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8v E2E: the audio waveform — real peaks, trim shading, fade ramps.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile94-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// a 2-second file that is loud in the first half and silent in the second
const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const rate = 8000, seconds = 2, n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const half = i < n / 2;
    dv.setInt16(44 + i * 2, half ? Math.sin((2 * Math.PI * 440 * i) / rate) * 20000 : 0, true);
  }
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  store.setAudio({ src: 'data:audio/wav;base64,' + btoa(bin), name: 'half.wav', type: 'audio/wav', duration: 2000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 1200));
  const cv = document.getElementById('tl-wave');
  if (!cv) return { canvas: false };
  const ctx = cv.getContext('2d');
  const left = ctx.getImageData(Math.round(cv.width * 0.2), 0, 1, cv.height).data;
  const right = ctx.getImageData(Math.round(cv.width * 0.8), 0, 1, cv.height).data;
  const countInk = (col) => { let c = 0; for (let i = 3; i < col.length; i += 4) if (col[i] > 20) c++; return c; };
  return { canvas: true, leftInk: countInk(left), rightInk: countInk(right), width: cv.width };
});
check('الموجة بتترسم في الخط الزمني', setup.canvas === true && setup.width > 300, setup.canvas ? `${setup.width}px` : 'no canvas');
check('النص الأول (الصوت العالي) مليان والنص التاني (الصامت) فاضي', setup.leftInk > setup.rightInk, `ink ${setup.leftInk} vs ${setup.rightInk}`);

// trimming shades the part that will not be exported
const trimmed = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = (() => {
    const cv = document.getElementById('tl-wave');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    return d.filter((_, i) => i % 4 === 3 && d[i] > 20).length;
  })();
  store.setAudioEdits({ trimStart: 200, trimEnd: 1200, fadeIn: 200, fadeOut: 200 });
  window.__pixexls.shell.renderBottom();
  await new Promise((r) => setTimeout(r, 1000));
  const cv = document.getElementById('tl-wave');
  const after = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const ink = after.filter((_, i) => i % 4 === 3 && after[i] > 20).length;
  return { before, ink };
});
check('القص بيتظلل على الموجة (الرسم بيتغير)', trimmed.ink !== trimmed.before, `${trimmed.before} → ${trimmed.ink}`);

// removing the audio removes the waveform too
const removed = await page.evaluate(async () => {
  window.__pixexls.store.clearAudio();
  window.__pixexls.shell.renderBottom();
  await new Promise((r) => setTimeout(r, 400));
  return { canvas: !!document.getElementById('tl-wave') };
});
check('من غير صوت مفيش موجة', removed.canvas === false, String(removed.canvas));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1000-wave.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
