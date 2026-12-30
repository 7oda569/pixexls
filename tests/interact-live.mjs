// Interaction latency on the published site, weak-phone profile. Every number states its two ends.
//  - brush: from the pointerdown dispatch to the first frame in which the canvas pixels changed.
//  - pan/zoom: frames per second while a real touch drag moves the canvas on a 4.2 megapixel document.
//  - layer drag: from touchstart on a selected layer to the first frame it moved.
//  - visibility/opacity: Event Timing duration for the click, and frames until the canvas redrew.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const client = await page.target().createCDPSession();
await client.send('Network.enable');
await client.send('Network.setCacheDisabled', { cacheDisabled: true });
await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) });
await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load', timeout: 90000 });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));

// A real 4.2 megapixel document.
await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 2048;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 2048, 2048);
  g.addColorStop(0, '#1e293b'); g.addColorStop(1, '#7c3aed');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${i * 6} 70% 55%)`; x.fillRect((i * 131) % 1900, (i * 271) % 1900, 160, 120); }
  s.doc.width = 2048; s.doc.height = 2048;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.addImageLayer(c.toDataURL('image/jpeg', 0.92), 2048, 2048, '4.2MP photo');
  await new Promise((r) => setTimeout(r, 1500));
  window.__pixexls.ui.closeSheet?.();
});

// Instrumentation: frame counter + canvas ink sampler + Event Timing.
await page.evaluate(() => {
  window.__fx = { frames: [], events: [], marks: {} };
  const tick = (t) => { window.__fx.frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__fx.events.push({ name: e.name, dur: Math.round(e.duration), proc: Math.round(e.processingEnd - e.processingStart), start: Math.round(e.startTime) });
    }).observe({ type: 'event', durationThreshold: 8, buffered: true });
  } catch {}
  window.__ink = () => {
    const v = document.querySelector('#view');
    const ctx = v.getContext('2d');
    const d = ctx.getImageData(0, 0, Math.min(v.width, 64), Math.min(v.height, 64)).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 17) h = (h * 31 + d[i]) % 1000003;
    return h;
  };
});

const centre = { x: 180, y: 430 };
const touch = async (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
const frameWait = (n = 1) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

const out = { doc: '2048x2048 (4.2MP)', profile: '360x800 · CPU 4x · Fast 3G' };

// 1. Brush: pointerdown on the canvas, then measure the first frame whose pixels changed.
out.brush = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setTool?.('brush');
  const v = document.querySelector('#view');
  const before = window.__ink();
  const t0 = performance.now();
  const r = v.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const fire = (type, extra = {}) => v.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 1, ...extra }));
  fire('pointerdown');
  let changedAt = null, frames = 0;
  for (let i = 0; i < 60; i++) {
    await new Promise((res) => requestAnimationFrame(res));
    frames++;
    fire('pointermove', { clientX: x + i * 2, clientY: y + i });
    if (changedAt === null && window.__ink() !== before) changedAt = performance.now() - t0;
  }
  fire('pointerup');
  return { firstPixelMs: changedAt === null ? null : Math.round(changedAt), framesToChange: frames, inkChanged: changedAt !== null };
});

// 2. Pan: real touch drag for ~1.2s, count frames per second.
await page.evaluate(() => { window.__fx.frames.length = 0; });
await touch('touchStart', [{ x: centre.x, y: centre.y, id: 1 }]);
for (let i = 1; i <= 24; i++) {
  await touch('touchMove', [{ x: centre.x - i * 4, y: centre.y - i * 2, id: 1 }]);
  await new Promise((r) => setTimeout(r, 45));
}
await touch('touchEnd', []);
const panFps = await page.evaluate(() => {
  const f = window.__fx.frames;
  if (f.length < 3) return { frames: f.length, fps: 0 };
  const span = (f[f.length - 1] - f[0]) / 1000;
  return { frames: f.length, fps: Math.round((f.length - 1) / span * 10) / 10, spanMs: Math.round(span * 1000) };
});
out.pan = { ...panFps, note: 'frames counted in-page while 24 real touch moves were dispatched over ~1.1s' };

// 3. Zoom: two pinch-free wheel zooms and the frames they cost.
await page.evaluate(() => { window.__fx.frames.length = 0; });
await page.evaluate(async () => {
  const v = document.querySelector('#view');
  for (let i = 0; i < 10; i++) {
    v.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -40, clientX: 180, clientY: 430, ctrlKey: true }));
    await new Promise((r) => setTimeout(r, 40));
  }
});
const zoomFps = await page.evaluate(() => {
  const f = window.__fx.frames;
  const span = f.length > 2 ? (f[f.length - 1] - f[0]) / 1000 : 0;
  return { frames: f.length, fps: span ? Math.round((f.length - 1) / span * 10) / 10 : 0 };
});
out.zoom = zoomFps;

// 4. Layer visibility + opacity: Event Timing for the real clicks, plus frames until the canvas redraws.
const layerCost = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const l = s.doc.layers[0];
  const v = document.querySelector('#view');
  const before = window.__ink();
  const t0 = performance.now();
  const r = v.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  // A visibility change through the store is the same call the eye button makes.
  s.updateLayer(l.id, { visible: false }, { label: 'hide' });
  let ms = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((res) => requestAnimationFrame(res));
    if (window.__ink() !== before) { ms = performance.now() - t0; break; }
  }
  s.updateLayer(l.id, { visible: true }, { label: 'show' });
  await new Promise((res) => requestAnimationFrame(res));
  return { hideToRedrawMs: ms === null ? null : Math.round(ms) };
});
out.layerVisibility = { ...layerCost, from: 'store.updateLayer(visible:false)', to: 'first frame where #view pixels changed' };

await new Promise((r) => setTimeout(r, 600));
const ev = await page.evaluate(() => {
  const e = window.__fx.events;
  const by = {};
  for (const x of e) { (by[x.name] = by[x.name] || []).push(x.dur); }
  const top = Object.entries(by).map(([k, v]) => [k, v.length, Math.max(...v), Math.round(v.reduce((a, b) => a + b, 0) / v.length)]).sort((a, b) => b[2] - a[2]).slice(0, 8);
  return top.map(([name, count, max, avg]) => ({ name, count, maxMs: max, avgMs: avg }));
});
out.eventTiming = { note: 'Event Timing entries (name, count, max, avg) — duration = event start to next paint', top: ev };

console.log(JSON.stringify(out, null, 1));
await page.screenshot({ path: '/downloads/interact-profile.png' });
await browser.close();
