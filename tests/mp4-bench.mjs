// How long a real MP4 export takes, measured on the published/local build: 4 seconds of 1080 at 30fps.
// Reports total, per frame, and the longest main-thread block, so an improvement can be stated as a number.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SECONDS = Number(process.env.SECS || 4);
const H = Number(process.env.HEIGHT || 1080);
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
const out = await page.evaluate(async (seconds, size) => {
  const s = window.__pixexls.store;
  s.doc.width = size; s.doc.height = size;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const c = document.createElement('canvas'); c.width = 700; c.height = 700;
  const cx = c.getContext('2d');
  const g = cx.createLinearGradient(0, 0, 700, 700); g.addColorStop(0, '#1d4ed8'); g.addColorStop(1, '#f59e0b');
  cx.fillStyle = g; cx.fillRect(0, 0, 700, 700);
  for (let i = 0; i < 60; i++) { cx.fillStyle = `hsl(${i * 6} 80% 55%)`; cx.beginPath(); cx.arc((i * 97) % 700, (i * 53) % 700, 40, 0, 6.3); cx.fill(); }
  const src = c.toDataURL('image/png');
  for (let i = 0; i < 3; i++) { const l = s.addImageLayer(src, 700, 700, 'L' + i); l.x = i * 60; l.y = i * 40; }
  s.commit('bench', { coalesce: false });
  const { exportMp4WebCodecs } = await import(new URL('js/engines/mp4-webcodecs.js', location.href).href);
  const stub = { doc: s.doc, frames: () => [{ duration: seconds * 1000, snap: null }] };
  // Longest main-thread block while the export runs.
  let longest = 0, last = performance.now();
  const tick = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; };
  const iv = setInterval(tick, 4);
  const t0 = performance.now();
  const res = await exportMp4WebCodecs(stub, { scale: 1, fps: 30, onProgress: () => {} });
  const ms = Math.round(performance.now() - t0);
  clearInterval(iv);
  return { ok: !!res.ok, reason: res.reason || null, frames: res.frames, bytes: res.bytes, codec: res.codec || null, bitrate: res.bitrate || null, ms, perFrameMs: res.frames ? Math.round((ms / res.frames) * 10) / 10 : null, longestBlockMs: Math.round(longest) };
}, SECONDS, H);
console.log(JSON.stringify(out));
await browser.close();
