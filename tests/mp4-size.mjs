// How big is a minute of MP4 at 1080×1080? Measured on a real export, not estimated from a formula:
// two timeline frames, encoded at the app's own settings, then the byte rate is read from the file.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const rows = [];
for (const [label, fps, scale, noisy, cap] of [['1080 · 15fps · رسومات مسطحة', 15, 1, false], ['1080 · 30fps · رسومات مسطحة', 30, 1, false], ['1080 · 30fps · ضوضاء (أسوأ حالة)', 30, 1, 'noise'], ['1080 · 30fps · صورة حقيقية', 30, 1, 'photo'], ['720 · 30fps · صورة حقيقية', 30, 0.6667, 'photo'], ['1080 · 30fps · صورة حقيقية · سقف ٢Mbps', 30, 1, 'photo', 2000000]]) {
  const out = await page.evaluate(async ({ fps, scale, noisy, cap }) => {
    const s = window.__pixexls.store;
    s.doc.width = 1080; s.doc.height = 1080;
    while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
    if (noisy === 'photo') {
      const src = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'site/img/editor.png'; });
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
      const c = cv.getContext('2d');
      c.fillStyle = '#101418'; c.fillRect(0, 0, 1080, 1080);
      if (src) c.drawImage(src, 0, 0, 1080, 1080);
      s.addImageLayer(cv.toDataURL('image/png'), 1080, 1080, 'photo');
      s.addFrame();
      s.addLayer('shape', { shape: 'rect', x: 60, y: 60, w: 260, h: 120, fill: '#e11d48' });
      s.addFrame();
    } else if (noisy) {
      // A photo-like layer: random detail everywhere, which is the hard case for a video encoder.
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
      const c = cv.getContext('2d');
      const img = c.createImageData(1080, 1080);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 60 + Math.random() * 180;
        img.data[i] = v; img.data[i + 1] = (v * 1.3) % 255; img.data[i + 2] = 255 - v; img.data[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
      s.addImageLayer(cv.toDataURL('image/png'), 1080, 1080, 'noise');
      s.addFrame();
      s.addLayer('shape', { shape: 'rect', x: 40, y: 40, w: 300, h: 300, fill: '#ffffff' });
      s.addFrame();
    } else {
    s.addLayer('shape', { shape: 'rect', x: 80, y: 80, w: 400, h: 400, fill: '#e11d48' });
    s.addFrame();
    s.addLayer('shape', { shape: 'rect', x: 600, y: 600, w: 400, h: 400, fill: '#2563eb' });
    s.addFrame();
    s.addLayer('shape', { shape: 'rect', x: 300, y: 300, w: 480, h: 480, fill: '#16a34a' });
    }
    const { exportMp4WebCodecs } = await import(new URL('js/engines/mp4-webcodecs.js', location.href).href);
    const r = await exportMp4WebCodecs(s, { scale, fps, bitrate: cap || 0 });
    return r.ok ? { bytes: r.bytes, ms: r.ms, frames: r.frames, fps: r.fps, w: r.width, h: r.height, bitrate: r.bitrate } : { error: r.reason };
  }, { fps, scale, noisy, cap });
  if (out.error) { rows.push({ label, error: out.error }); continue; }
  const seconds = out.frames / out.fps;
  const kbps = (out.bytes * 8) / seconds / 1000;
  rows.push({ label, ...out, seconds: +seconds.toFixed(2), kbps: Math.round(kbps), perMinuteMB: +((kbps * 60) / 8 / 1024).toFixed(1) });
}
console.log(JSON.stringify(rows, null, 1));
await browser.close();
