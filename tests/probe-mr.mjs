import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprobemr-')) });
const page = await browser.newPage();
await page.goto('data:text/html,<canvas id=c width=64 height=64></canvas>');
const out = await page.evaluate(async () => {
  const cv = document.getElementById('c');
  const ctx = cv.getContext('2d');
  const stream = cv.captureStream(10);
  const types = ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
  const mime = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  if (!mime) return { ok: false, reason: 'no mime' };
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise(r => { rec.onstop = r; });
  rec.start();
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = i % 2 ? '#f00' : '#00f';
    ctx.fillRect(0, 0, 64, 64);
    await new Promise(r => setTimeout(r, 50));
  }
  rec.stop();
  await done;
  const blob = new Blob(chunks, { type: mime });
  return { ok: true, mime, size: blob.size };
});
console.log(JSON.stringify(out));
await browser.close();
