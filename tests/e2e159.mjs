// Video playback speed E2E: the speed is a property of the layer, it reaches the real <video>
// element, and a faster speed really moves the playhead further in the same wall-clock time.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const CLIP = process.env.CLIP || '/tmp/e2e159-clip.mp4';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile159-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoLayer');
  await new Promise((r) => setTimeout(r, 600));
});
const [fileInput] = await page.$$('#vl-file');
await fileInput.uploadFile(CLIP);
await page.waitForFunction(() => (window.__pixexls.store.doc.layers || []).some((l) => l.type === 'video'), { timeout: 20000 });
await wait(1200);

const ui = await page.evaluate(async () => {
  const btns = [...document.querySelectorAll('[data-vspeed]')];
  return { count: btns.length, values: btns.map((b) => b.dataset.vspeed), on: btns.filter((b) => b.classList.contains('on')).map((b) => b.dataset.vspeed) };
});
check('في أربع سرعات في شيت الفيديو', ui.count === 4 && ui.values.join(',') === '0.5,1,1.5,2', ui.values.join(','));
check('السرعة الافتراضية ١× مختارة', ui.on.join(',') === '1', ui.on.join(','));

const applied = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  await vl.videoElementFor(layer);
  const el = await vl.videoElementFor(layer);
  const startRate = el.playbackRate;
  document.querySelector('[data-vspeed="2"]').click();
  await new Promise((r) => setTimeout(r, 200));
  const rate2 = el.playbackRate;
  const stored2 = layer.speed;
  document.querySelector('[data-vspeed="0.5"]').click();
  await new Promise((r) => setTimeout(r, 200));
  const rate05 = el.playbackRate;
  const onChip = document.querySelector('[data-vspeed="0.5"]').classList.contains('on');
  const offChip = document.querySelector('[data-vspeed="2"]').classList.contains('on');
  document.querySelector('[data-vspeed="1"]').click();
  await new Promise((r) => setTimeout(r, 150));
  return { startRate, rate2, stored2, rate05, onChip, offChip, back: el.playbackRate };
});
check('العنصر بيبدأ على ١×', applied.startRate === 1, String(applied.startRate));
check('اختيار ٢× بيوصل لعنصر الفيديو', applied.rate2 === 2 && applied.stored2 === 2, `playbackRate=${applied.rate2} · layer.speed=${applied.stored2}`);
check('و٠.٥× كذلك', applied.rate05 === 0.5, String(applied.rate05));
check('الزر المختار بيتعلّم لوحده', applied.onChip && !applied.offChip, '');
check('والرجوع لـ١× بيرجّع المعدل', applied.back === 1, String(applied.back));

// real measurement: the same wall-clock time moves the playhead further at 2× than at 1×
const measured = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const el = await vl.videoElementFor(layer);
  const run = async (speed) => {
    s.setVideoFlags(layer.id, { speed, muted: true, loop: true });
    el.pause();
    el.currentTime = 0;
    await new Promise((r) => setTimeout(r, 120));
    const t0 = el.currentTime;
    await el.play();
    await new Promise((r) => setTimeout(r, 900));
    const t1 = el.currentTime;
    el.pause();
    return Math.round((t1 - t0) * 100) / 100;
  };
  const one = await run(1);
  const two = await run(2);
  const half = await run(0.5);
  s.setVideoFlags(layer.id, { speed: 1 });
  return { one, two, half, ratio: one ? Math.round((two / one) * 100) / 100 : 0 };
});
check('٢× بيمشي أسرع من ١× فعلاً', measured.two > measured.one * 1.4, `١× ${measured.one} ثا · ٢× ${measured.two} ثا · النسبة ${measured.ratio}`);
check('و٠.٥× بيمشي أبطأ', measured.half < measured.one * 0.85, `٠.٥× ${measured.half} ثا`);

const saved = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  s.setVideoFlags(layer.id, { speed: 2 });
  const json = JSON.parse(JSON.stringify(s.doc));
  const kept = (json.layers.find((l) => l.id === layer.id) || {}).speed;
  s.setVideoFlags(layer.id, { speed: 1 });
  const res = s.setVideoFlags(layer.id, { speed: 99 });
  return { kept, clamped: res.speed };
});
check('السرعة بتتحفظ مع المشروع', saved.kept === 2, String(saved.kept));
check('والقيمة الغريبة بتتقصّ لحد ٤×', saved.clamped === 4, String(saved.clamped));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
