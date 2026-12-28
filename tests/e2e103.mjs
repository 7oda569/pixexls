import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9h E2E: the mini waveform of every track drags its own trim handles.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile103-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const ids = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const mk = (freq) => {
    const rate = 8000, n = rate * 2;
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    w(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * freq * i) / rate) * 15000, true);
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  };
  store.setAudio({ src: mk(300), name: 'a.wav', type: 'audio/wav', duration: 2000 });
  store.addAudioTrack({ src: mk(500), name: 'b.wav', type: 'audio/wav', duration: 2000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 1200));
  return store.audioTracks().map((t) => t.id);
});
check('في مسارين صوت في اللوحة', ids.length === 2, JSON.stringify(ids));

const box = await page.evaluate((trackId) => {
  const cv = document.querySelector(`[data-track-wave="${trackId}"]`);
  if (!cv) return null;
  cv.scrollIntoView({ block: 'center' });
  const r = cv.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}, ids[1]);
check('كل مسار ليه موجة صغيرة قابلة للسحب', !!box && box.w > 100, JSON.stringify(box));

// Drag the right end of track 2's waveform left to about 60%: preview live, commit on release.
await page.mouse.move(box.x + box.w - 2, box.y + box.h / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.8, box.y + box.h / 2, { steps: 4 });
await wait(120);
const during = await page.evaluate((trackId) => {
  const el = document.querySelector(`[data-track-t1="${trackId}"]`);
  return { shown: el ? el.value : null, stored: window.__pixexls.store.audioTracks().find((t) => t.id === trackId).trimEnd };
}, ids[1]);
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h / 2, { steps: 4 });
await wait(120);
await page.mouse.up();
await wait(700);

const after = await page.evaluate((trackId) => {
  const t = window.__pixexls.store.audioTracks().find((x) => x.id === trackId);
  const el = document.querySelector(`[data-track-t1="${trackId}"]`);
  return { trimEnd: t.trimEnd, trimStart: t.trimStart, shown: el ? Number(el.value) : null, first: window.__pixexls.store.audioTracks()[0].trimEnd };
}, ids[1]);
check('السحب بيحرّك الطرف على طول (معاينة قبل ما تسيب)', Number(during.shown) < 2, `${during.shown} / مخزّن ${during.stored}`);
check('وسيب الماوس بيثبّت القص على المسار الصح', Math.abs((after.trimEnd || 0) - 1200) < 160, `${after.trimEnd}`);
check('والمسار التاني مااتغيّرش', after.first == null, String(after.first));
check('والرقم في اللوحة بيوافق اللي اتخزن', Math.abs(after.shown * 1000 - after.trimEnd) < 60, `${after.shown}s`);

// The big waveform for the first track is still there and still drags.
const big = await page.evaluate(() => !!document.getElementById('tl-wave'));
check('الموجة الكبيرة للمسار الأول لسه موجودة', big === true, '');

await page.screenshot({ path: 'tests/shots/1080-track-drag.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
