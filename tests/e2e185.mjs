// The big waveform is not stuck on the first track: clicking a track's mini wave puts that
// track on the big canvas, and dragging the big canvas trims that track (and only that one).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile185-')) });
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
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * freq * i) / rate) * 16000, true);
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  };
  store.setAudio({ src: mk(220), name: 'low.wav', type: 'audio/wav', duration: 2000 });
  store.addAudioTrack({ src: mk(880), name: 'high.wav', type: 'audio/wav', duration: 2000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 1200));
  return store.audioTracks().map((t) => ({ id: t.id, name: t.name }));
});
await wait(600);

const waveInfo = () => page.evaluate(() => {
  const cv = document.querySelector('#tl-wave');
  if (!cv) return null;
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let ink = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) ink += 1;
  return { trackId: cv.getAttribute('data-wave-track'), ink };
});

let w = await waveInfo();
check('الموجة الكبيرة بتبدأ على المسار الأول', w && w.trackId === ids[0].id && w.ink > 500, w ? `${w.trackId === ids[0].id ? 'الأول' : 'غيره'} · ${w.ink}` : 'مفيش كانفس');

// click the second track's mini wave → the big waveform switches to it
const switched = await page.evaluate(async (secondId) => {
  const cv = document.querySelector(`[data-track-wave="${secondId}"]`);
  if (!cv) return { ok: false };
  const r = cv.getBoundingClientRect();
  const at = (f) => ({ clientX: r.left + r.width * f, clientY: r.top + r.height / 2 });
  const fire = (type, f) => cv.dispatchEvent(new PointerEvent(type, { ...at(f), bubbles: true, pointerId: 71, isPrimary: true }));
  fire('pointerdown', 0.5);
  fire('pointerup', 0.5);
  await new Promise((res) => setTimeout(res, 700));
  return { ok: true };
}, ids[1].id);
await wait(400);
w = await waveInfo();
check('الضغط على موجة المسار التاني بينقله للموجة الكبيرة', switched.ok && w.trackId === ids[1].id, w ? String(w.trackId === ids[1].id) : 'مفيش كانفس');

// dragging the big waveform now trims the SECOND track only
// give the first track its own trim so "the other track did not change" is a real comparison
await page.evaluate((firstId) => {
  window.__pixexls.store.setAudioEdits({ trimStart: 100, trimEnd: 1900 }, firstId);
  window.__pixexls.shell.renderBottom();
}, ids[0].id);
await wait(900);
const before = await page.evaluate(() => window.__pixexls.store.audioTracks().map((t) => ({ id: t.id, trimStart: t.trimStart, trimEnd: t.trimEnd })));
const drag = await page.evaluate(async () => {
  const cv = document.querySelector('#tl-wave');
  const r = cv.getBoundingClientRect();
  const at = (f) => ({ clientX: r.left + r.width * f, clientY: r.top + r.height / 2 });
  const fire = (type, f) => cv.dispatchEvent(new PointerEvent(type, { ...at(f), bubbles: true, pointerId: 72, isPrimary: true }));
  fire('pointerdown', 1);
  fire('pointermove', 0.6);
  fire('pointerup', 0.6);
  await new Promise((res) => setTimeout(res, 900));
  return true;
});
const after = await page.evaluate(() => window.__pixexls.store.audioTracks().map((t) => ({ id: t.id, trimStart: t.trimStart, trimEnd: t.trimEnd })));
const t1 = (arr) => (arr.find((t) => t.id === ids[0].id) || {}).trimEnd;
const t2 = (arr) => (arr.find((t) => t.id === ids[1].id) || {}).trimEnd;
check('سحب الموجة الكبيرة بيقص المسار المعروض', drag && Math.abs((t2(after) ?? 2000) - 1200) < 250, `${t2(before)} → ${t2(after)}`);
const firstOf = (arr) => arr.find((t) => t.id === ids[0].id) || {};
check('والمسار الأول ما اتغيرش', firstOf(before).trimStart === firstOf(after).trimStart && firstOf(before).trimEnd === firstOf(after).trimEnd,
  `${firstOf(before).trimStart}/${firstOf(before).trimEnd} → ${firstOf(after).trimStart}/${firstOf(after).trimEnd}`);

// the choice survives a re-render of the dock
await page.evaluate(() => window.__pixexls.shell.renderBottom());
await wait(900);
w = await waveInfo();
check('اختيار المسار بيفضل بعد إعادة الرسم', w && w.trackId === ids[1].id, w ? String(w.trackId === ids[1].id) : 'مفيش كانفس');

await page.evaluate(() => { document.querySelector('#tl-wave')?.scrollIntoView({ block: 'center' }); });
await wait(400);
await page.screenshot({ path: '/downloads/audio-big-wave-129.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
