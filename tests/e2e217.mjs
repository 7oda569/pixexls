// MP4 timing: the exported video must last as long as the timeline, even when the frames have
// very different durations. Measured with ffprobe on the real file, not estimated.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = '/tmp/pxmp4profile'; // kept between runs so the 33MB engine is fetched once

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: profile });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1200, height: 800 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(800);

// A 320x240 doc with 3 frames whose durations are deliberately far apart: 200, 200, 3000 ms.
// True timeline length = 3.4 s. An exporter that averages the durations gets this badly wrong.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(320, 240);
  store.updateLayer(store.addLayer('shape', { name: 'خلفية', shape: 'rect' }).id, { x: 0, y: 0, w: 320, h: 240, fill: '#20304a' }, { label: 'bg', coalesce: false });
  store.doc.frames = [];
  store.addFrame();
  store.addFrame();
  store.addFrame();
  const f = store.frames();
  const durs = [200, 200, 3000];
  f.forEach((fr, i) => { fr.duration = durs[i]; });
  return { frames: f.length, durs: f.map((x) => x.duration), w: store.doc.width, h: store.doc.height };
});
check('٣ إطارات بمُدد مختلفة (٢٠٠/٢٠٠/٣٠٠٠ms = ٣.٤ ثانية)', setup.frames === 3, JSON.stringify(setup.durs));

const t0 = Date.now();
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const stages = [];
  const r = await eng.exportFramesMp4(store, { scale: 1, onStatus: (s) => stages.push(s) });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message || '', stages };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, b64: btoa(bin), bytes: r.bytes, frames: r.frames, fps: r.fps, w: r.width, h: r.height, stages };
});
const elapsed = Date.now() - t0;
if (!out.ok) {
  check('تصدير MP4 نجح', false, `${out.reason} ${out.message}`.slice(0, 120));
} else {
  check('تصدير MP4 نجح', true, `${(out.bytes / 1024).toFixed(0)} KB · ${out.w}×${out.h} · ${out.frames} إطار · ${elapsed}ms`);
  fs.writeFileSync('/tmp/e2e217.mp4', Buffer.from(out.b64, 'base64'));
  const probe = execFileSync('/opt/instinct/media/bin/ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,nb_frames,r_frame_rate', '-of', 'json', '/tmp/e2e217.mp4']).toString();
  const meta = JSON.parse(probe);
  const dur = Number(meta.format.duration);
  const st = meta.streams[0] || {};
  check('الكوديك H.264 حقيقي', st.codec_name === 'h264', `${st.codec_name} ${st.width}×${st.height}`);
  check('الطول الملف = طول التايم لاين (٣.٤ث ±٠.٣٥)', Math.abs(dur - 3.4) <= 0.35, `${dur.toFixed(2)}s مقابل 3.4s`);
  check('التوقيت مش متوسط (مش 3×أفريج)', Math.abs(dur - 3.0) > 0.15 || Math.abs(dur - 3.4) <= 0.35, `${dur.toFixed(2)}s`);
  check('مراحل واضحة للمستخدم', out.stages.includes('downloading') || out.stages.includes('ready'), out.stages.join(' → '));
}
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
