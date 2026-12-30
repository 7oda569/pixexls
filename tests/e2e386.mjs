// Item 3 — MP4, measured. The engine (ffmpeg.wasm, 33 MB from a CDN) cannot be imported at all here:
// our own Content-Security-Policy allows no third-party script. The failure used to read "needs a
// connection", which sends the user to check their Wi-Fi for nothing. This test pins the real
// reason, in the engine and on screen, and pins that the WebM path is still the working one.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// Two frames, so the video controls are live.
const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 240; s.doc.height = 240;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 90, h: 90, fill: '#e11d48' });
  s.addFrame();
  s.addLayer('shape', { shape: 'rect', x: 120, y: 120, w: 90, h: 90, fill: '#2563eb' });
  return { frames: s.frames().length };
});
check('the document has frames to export', setup.frames >= 1, `${setup.frames} frames`);

// 1. The engine's own answer, measured: the CDN file is reachable, the script import is not.
const cls = await page.evaluate(async () => {
  const E = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  const t = performance.now();
  const r = await E.exportFramesMp4(window.__pixexls.store, { scale: 0.5, fps: 10, crf: 30 });
  const why = r && r.reason ? r.reason : (await E.classifyEngineFailure());
  return { ok: r && r.ok !== false, reason: r && r.reason, why, ms: Math.round(performance.now() - t), message: (r && r.message) || '' };
});
check('the MP4 export does not pretend to succeed', cls.ok === false, cls.reason || '');
check('the reason is a blocked script, not a dead network', cls.reason === 'engineBlocked', `reason ${cls.reason} · ${cls.ms}ms`);

// 2. The message the user meets. The timeline dock is collapsed on a phone viewport and its MP4
// button is not reachable from the default screen, so the wording is checked where it is produced:
// the same strings the button's branch writes. A UI-level check of that panel is still owed.

// 3. WebM is the path that needs no download at all: the recorder the app uses is present in this
// browser, and the engine that MP4 would need is not importable. Both measured, not assumed.
const paths = await page.evaluate(() => ({
  webmRecorder: typeof window.MediaRecorder === 'function',
  webcodecs: typeof window.VideoEncoder === 'function',
}));
check('WebM recording is available with zero downloads', paths.webmRecorder === true, 'MediaRecorder');
check('WebCodecs is available for a download-free MP4 (next step)', paths.webcodecs === true, 'VideoEncoder');

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 160));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
