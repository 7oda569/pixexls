import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8w E2E: dragging the trim handles on the waveform.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile95-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const rate = 8000, n = rate * 4;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 300 * i) / rate) * 15000, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  store.setAudio({ src: 'data:audio/wav;base64,' + btoa(bin), name: 'four.wav', type: 'audio/wav', duration: 4000 });
  window.__pixexls.shell.openTimeline();
  await new Promise((r) => setTimeout(r, 1000));
  const cv = document.getElementById('tl-wave');
  const r = cv.getBoundingClientRect();
  return { canvas: !!cv, rect: { left: Math.round(r.left), width: Math.round(r.width) }, trimStart: store.doc.audio.trimStart, trimEnd: store.doc.audio.trimEnd };
});
check('الموجة موجودة وبمقاس حقيقي', setup.canvas && setup.rect.width > 300, JSON.stringify(setup.rect));

const drag = async (fromF, toF, pointerId) => page.evaluate(async (from, to, pid) => {
  const { store } = window.__pixexls;
  const cv = document.getElementById('tl-wave');
  const r = cv.getBoundingClientRect();
  const ev = (f) => new PointerEvent('pointermove', { clientX: r.left + r.width * f, clientY: r.top + r.height / 2, bubbles: true, pointerId: pid, buttons: 1 });
  cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * from, clientY: r.top + r.height / 2, bubbles: true, pointerId: pid, buttons: 1 }));
  cv.dispatchEvent(ev(to));
  cv.dispatchEvent(new PointerEvent('pointerup', { clientX: r.left + r.width * to, clientY: r.top + r.height / 2, bubbles: true, pointerId: pid }));
  await new Promise((res) => setTimeout(res, 400));
  return { start: store.doc.audio.trimStart, end: store.doc.audio.trimEnd ?? (store.doc.audio.duration || 0) };
}, fromF, toF, pointerId);

const first = await drag(0.02, 0.25, 11);
check('سحب البداية بيحط نقطة القص (~١ ثانية)', Math.abs(first.start - 1000) < 200, `${first.start}ms`);

const second = await drag(0.98, 0.75, 12);
check('سحب النهاية بيحط نهاية القص (~٣ ثواني)', Math.abs(second.end - 3000) < 200, `${second.end}ms`);
check('والبداية ماتغيّرتش في السحب التاني', Math.abs(second.start - first.start) < 60, `${second.start}`);

const clamped = await drag(0.2, 0.95, 13);
check('السحب بعد النهاية بيتقص ومابيعكسهاش', clamped.start < clamped.end, `${clamped.start} < ${clamped.end}`);

const persisted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const round = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  return { start: round.audio.trimStart, end: round.audio.trimEnd, input: document.querySelector('[data-track-t0]').value };
});
check('القص بالسحب بيتحفظ مع المشروع', persisted.start === clamped.start, JSON.stringify(persisted));
check('الخانة الرقمية متزامنة مع السحب', Math.abs(Number(persisted.input) * 1000 - persisted.start) < 60, persisted.input);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1010-wave-drag.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
