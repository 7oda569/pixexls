import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9d E2E: every audio track shows its own waveform, with its own trim shading.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile99-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  // track 1: loud the whole way · track 2: loud first half, silent second half
  const mk = (halfSilent) => {
    const rate = 8000, n = rate * 2;
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    w(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const amp = halfSilent && i > n / 2 ? 0 : Math.sin((2 * Math.PI * 300 * i) / rate) * 16000;
      dv.setInt16(44 + i * 2, amp, true);
    }
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  };
  store.setAudio({ src: mk(false), name: 'full.wav', type: 'audio/wav', duration: 2000 });
  store.addAudioTrack({ src: mk(true), name: 'half.wav', type: 'audio/wav', duration: 2000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 1200));
  const canvases = [...document.querySelectorAll('[data-track-wave]')];
  const ink = canvases.map((cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
    return n;
  });
  const halves = canvases.map((cv) => {
    const ctx = cv.getContext('2d');
    const left = ctx.getImageData(Math.round(cv.width * 0.25), 0, 1, cv.height).data;
    const right = ctx.getImageData(Math.round(cv.width * 0.8), 0, 1, cv.height).data;
    const count = (col) => { let c = 0; for (let i = 3; i < col.length; i += 4) if (col[i] > 20) c++; return c; };
    return { left: count(left), right: count(right) };
  });
  return { canvases: canvases.length, ink, halves };
});
check('كل مسار ليه موجة خاصة', setup.canvases === 2, String(setup.canvases));
check('الموجتين اترسموا فعلًا', setup.ink.every((n) => n > 20), JSON.stringify(setup.ink));
check('المسار الكامل مليان للنهاية، والنصّ الفاضي فاضي في نصه التاني',
  setup.halves[0].right >= 5 && setup.halves[1].right < setup.halves[1].left, JSON.stringify(setup.halves));

// trimming one track shades only its own waveform
const shaded = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const second = store.audioTracks()[1];
  const before = [...document.querySelectorAll('[data-track-wave]')].map((cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n;
  });
  store.setAudioEdits({ trimStart: 1000 }, second.id);
  window.__pixexls.shell.renderBottom();
  await new Promise((r) => setTimeout(r, 900));
  const after = [...document.querySelectorAll('[data-track-wave]')].map((cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n;
  });
  return { before, after };
});
check('القص بيظلل موجة المسار المطلوب بس', shaded.after[0] === shaded.before[0] && shaded.after[1] !== shaded.before[1], JSON.stringify(shaded));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => { const el = document.getElementById('bottom-body'); el.scrollTop = el.scrollHeight; });
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1040-track-waves.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
