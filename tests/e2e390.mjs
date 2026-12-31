// MP4 that actually plays, measured. The engine writes the container itself (no ffmpeg, no download),
// then the file is loaded into a real <video> element: if the browser reports the right size, a
// duration and can seek into it, the file is an MP4 and not just bytes with the right magic.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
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

// Two frames, one second each: a moving square, so the video has real motion to encode.
const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 540; s.doc.height = 540;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 20, y: 200, w: 160, h: 160, fill: '#e11d48' });
  s.addFrame();
  s.addLayer('shape', { shape: 'rect', x: 340, y: 200, w: 160, h: 160, fill: '#2563eb' });
  return { frames: s.frames().length };
});
check('the timeline has frames', setup.frames >= 1, `${setup.frames} frames`);

// 1. Export with our own writer.
const run = await page.evaluate(async () => {
  const { exportMp4WebCodecs, webcodecsMp4Supported } = await import(new URL('js/engines/mp4-webcodecs.js', location.href).href);
  if (!webcodecsMp4Supported()) return { supported: false };
  const r = await exportMp4WebCodecs(window.__pixexls.store, { scale: 1, fps: 15, onProgress: () => {} });
  if (!r.ok) return { supported: true, ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  const ascii = (from, len) => String.fromCharCode(...buf.slice(from, from + len));
  // Walk the top-level boxes: ftyp first, then mdat, then moov.
  const boxes = [];
  let at = 0;
  while (at + 8 <= buf.length && boxes.length < 12) {
    const size = (buf[at] << 24 | buf[at + 1] << 16 | buf[at + 2] << 8 | buf[at + 3]) >>> 0;
    const type = ascii(at + 4, 4);
    boxes.push({ type, size });
    if (!size || size < 8) break;
    at += size;
  }
  // Play it: the only proof that matters.
  const url = URL.createObjectURL(r.blob);
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  const meta = await new Promise((resolve) => {
    const done = () => resolve({ w: video.videoWidth, h: video.videoHeight, d: video.duration, ready: video.readyState });
    video.onloadedmetadata = done;
    video.onerror = () => resolve({ error: (video.error && video.error.code) || -1 });
    setTimeout(() => resolve({ timeout: true, ready: video.readyState }), 8000);
  });
  // And decode a frame, so the sample data itself is proven, not just the header. Seeking is used
  // instead of play(): headless Chrome can leave a play() promise pending forever, and that would
  // look like a broken file when the file is fine.
  let decoded = null;
  if (!meta.error && !meta.timeout) {
    try {
      await new Promise((resolve) => {
        const done = () => resolve();
        video.addEventListener('seeked', done, { once: true });
        setTimeout(done, 3000);
        video.currentTime = Math.min(0.2, Math.max(0.05, (meta.d || 1) / 2));
      });
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      c.getContext('2d').drawImage(video, 0, 0, 64, 64);
      const px = c.getContext('2d').getImageData(0, 0, 64, 64).data;
      let ink = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] < 240 || px[i + 1] < 240 || px[i + 2] < 240) ink += 1;
      decoded = ink;
    } catch (e) { decoded = -1; }
  }
  URL.revokeObjectURL(url);
  return { supported: true, ok: true, bytes: r.bytes, ms: r.ms, width: r.width, height: r.height, fps: r.fps, frames: r.frames, codec: r.codec, boxes, meta, decoded };
});

if (!run.supported) {
  check('WebCodecs is available in this browser', false, 'no VideoEncoder');
} else {
  check('the export ran', run.ok === true, run.ok ? `${run.ms}ms · ${(run.bytes / 1024).toFixed(0)} KB · ${run.codec}` : `${run.reason} ${run.message || ''}`);
  check('the file starts with an ftyp box', run.boxes && run.boxes[0] && run.boxes[0].type === 'ftyp', JSON.stringify(run.boxes && run.boxes.map((b) => b.type)));
  check('it carries the sample data and the index', run.boxes && run.boxes.some((b) => b.type === 'mdat') && run.boxes.some((b) => b.type === 'moov'), 'mdat + moov');
  check('the browser reads the right frame size', run.meta && run.meta.w === run.width && run.meta.h === run.height, JSON.stringify(run.meta));
  const expected = run.frames / run.fps;
check('the browser reports the duration the frames add up to', run.meta && Math.abs(run.meta.d - expected) < 0.1, `${run.meta && run.meta.d}s vs ${expected.toFixed(3)}s for ${run.frames} frames at ${run.fps}fps`);
  check('a frame decodes to real pixels', typeof run.decoded === 'number' && run.decoded > 10, `${run.decoded} non-white pixels in a 64×64 grab`);
}

// The export panel is the place a phone user can actually reach: press its MP4 button for real and
// read the line it writes.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  for (let i = 0; i < 60; i++) { if (document.getElementById('ex-mp4')) break; await new Promise((r) => setTimeout(r, 100)); }
  const btn = document.getElementById('ex-mp4');
  if (!btn) return { present: false };
  btn.click();
  let note = '';
  for (let i = 0; i < 150; i++) {
    note = (document.getElementById('ex-mp4-note') || {}).textContent || '';
    if (/MB ·|فشل|Failed|مش بيدعم/.test(note)) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return { present: true, note: note.trim(), disabled: btn.disabled };
});
check('the export panel has a real MP4 button', panel.present === true);
check('pressing it produces a file and says how big', /MB ·/.test(panel.note || ''), (panel.note || '').slice(0, 70));
check('the button is usable again afterwards', panel.disabled === false, '');

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
