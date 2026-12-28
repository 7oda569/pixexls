import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const b64 = fs.readFileSync('/tmp/e2e156-clip.mp4').toString('base64');
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprobe-vl-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 160)));
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await page.evaluate((b64) => { window.__clip = b64; }, b64);
const out = await page.evaluate(async () => {
  const log = (m) => console.log('probe', m);
  const s = window.__pixexls.store;
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const bin = atob(window.__clip);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'video/mp4' });
  log('start');
  const saved = await vl.saveVideoAsset('asset-1', blob, { name: 'clip.mp4' });
  log('asset');
  const still = await vl.stillFromAsset('asset-1', 0.6, { width: 320, height: 180 });
  const layer = s.addVideoLayer({ assetId: 'asset-1', w: 320, h: 180, duration: 2, poster: still.dataUrl, name: 'كليب' });
  // wait for the element to decode, then check the canvas actually has the frame
  log('still');
  const el = await vl.videoElementFor(layer);
  log('element');
  const frame = vl.videoFrameSource(layer);
  const canvas = vl.videoFrameCanvas(layer);
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let ink = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] > 12 || px[i + 1] > 12 || px[i + 2] > 12) ink += 1;
  // playback
  const played = await s.toggleVideoPlayback(layer.id);
  await new Promise((r) => setTimeout(r, 400));
  const playing = vl.isPlaying(layer.id);
  const t1 = vl.videoFrameSource(layer)?.currentTime ?? -1;
  await s.toggleVideoPlayback(layer.id);
  const stopped = !vl.isPlaying(layer.id);
  // model round trip
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = modelDoc(s.doc);
  const back = validateDocument(snap);
  const backLayer = back ? back.layers.find((l) => l.id === layer.id) : null;
  return {
    saved, still: still.ok ? { w: still.width, h: still.height } : still.reason,
    layerType: layer.type, el: !!el, frameSrc: !!frame, canvas: { w: canvas.width, h: canvas.height, ink },
    played, playing, t1, stopped,
    roundTrip: backLayer ? { type: backLayer.type, assetId: backLayer.assetId, trimEnd: backLayer.trimEnd, loop: backLayer.loop, poster: !!backLayer.poster } : null
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
