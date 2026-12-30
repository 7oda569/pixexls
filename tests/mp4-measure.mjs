// Item 3 — the MP4 engine, measured rather than asserted. One real export on the published site:
// how many bytes come down the wire for the engine, how long the whole thing takes, and what the
// file costs. Every number below is read from the run, not typed in.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const out = {};
const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.setCacheEnabled(false); // a cold first export is the number that matters
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

// A two-frame document at quarter scale: small enough to finish, real enough to encode.
const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 320; s.doc.height = 320;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 120, h: 120, fill: '#e11d48' });
  s.addFrame();
  s.addLayer('shape', { shape: 'rect', x: 150, y: 150, w: 120, h: 120, fill: '#2563eb' });
  return { frames: s.frames().length, w: s.doc.width, h: s.doc.height };
});
console.log('setup', JSON.stringify(setup));

const t0 = Date.now();
const result = await page.evaluate(async () => {
  const t = performance.now();
  const marks = {};
  const { exportFramesMp4 } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  let firstStatusAt = null;
  const r = await exportFramesMp4(window.__pixexls.store, {
    scale: 1, fps: 15, crf: 26,
    onStatus: (state) => { if (!firstStatusAt && state === 'encoding') firstStatusAt = performance.now(); marks[state] = Math.round(performance.now() - t); },
  });
  const ms = Math.round(performance.now() - t);
  // What actually came down the wire for the engine, straight from the resource timings.
  const net = performance.getEntriesByType('resource')
    .filter((e) => /unpkg\.com|ffmpeg|\.wasm/.test(e.name))
    .map((e) => ({ url: e.name.split('/').slice(-1)[0], bytes: e.transferSize || e.encodedBodySize || 0, ms: Math.round(e.duration) }));
  const engineBytes = net.reduce((n, e) => n + e.bytes, 0);
  return {
    ok: r && r.ok !== false, reason: r && r.reason, ms,
    outBytes: r && r.blob ? r.blob.size : (r && r.size) || null,
    outName: r && r.fileName, frames: r && r.frames,
    engineBytes, net: net.slice(0, 6), marks,
  };
});
out.wallMs = Date.now() - t0;
out.result = result;
console.log(JSON.stringify(out, null, 1));
// The classification is the deliverable, not just the failure: a dead network and a blocked script
// must not read the same to the user.
const cls = await page.evaluate(async () => {
  const { classifyEngineFailure } = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  const why = await classifyEngineFailure();
  const online = navigator.onLine;
  return { why, online };
});
console.log('classification', JSON.stringify(cls));
console.log('errors', errs.slice(0, 3));
await browser.close();
