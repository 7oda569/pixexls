// Video export for the timeline: every frame is rendered to a real canvas, the
// canvas stream is recorded with MediaRecorder, and the result is a WebM file
// you can play or share. Honest limits: no audio, and the codec is whatever the
// browser supports (VP9/VP8 in Chrome and Firefox, nothing in Safari before 16).
import { renderDocument } from './render-engine.js';
import { validateDocument } from './document-engine.js';

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm'
];

export function videoMime() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((t) => window.MediaRecorder.isTypeSupported(t)) || '';
}

export function videoSupported() {
  return typeof document !== 'undefined'
    && typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function'
    && !!videoMime();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Render the timeline frames into a WebM video.
//   fps      how many timeline frames play per second (6 = each frame on screen ~167ms)
//   scale    resolution multiplier (1 = document size)
export async function exportFramesVideo(store, { fps = 6, scale = 1, onProgress } = {}) {
  const frames = store.frames();
  if (frames.length < 2) return { ok: false, reason: 'needTwoFrames' };
  const mime = videoMime();
  if (!mime) return { ok: false, reason: 'noVideoSupport' };
  const base = store.doc;
  const width = Math.max(2, Math.round(base.width * scale));
  const height = Math.max(2, Math.round(base.height * scale));
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  // Manual capture: the canvas only emits a frame when it changes, so holding a
  // frame would otherwise be dropped. captureStream(0) + requestFrame keeps the
  // timing the user sees in the timeline.
  const stream = cv.captureStream(0);
  const track = stream.getVideoTracks()[0];
  const forceFrame = () => { if (track && typeof track.requestFrame === 'function') track.requestFrame(); };
  const rec = new window.MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((resolve) => { rec.onstop = resolve; });
  const drawFrame = (snap) => {
    let doc = null;
    try { doc = validateDocument(JSON.parse(JSON.stringify(snap))); } catch (err) { return; }
    if (!doc) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    renderDocument(doc, ctx, { scale: Math.min(width / doc.width, height / doc.height) });
  };
  const tick = Math.max(16, Math.round(1000 / fps));
  rec.start();
  drawFrame(frames[0].snap);
  forceFrame();
  await sleep(tick * 2);
  for (let i = 0; i < frames.length; i += 1) {
    drawFrame(frames[i].snap);
    onProgress?.(i + 1, frames.length);
    forceFrame();
    await sleep(tick);
  }
  await sleep(tick * 2);
  rec.stop();
  await stopped;
  const blob = new Blob(chunks, { type: mime });
  return {
    ok: blob.size > 0,
    reason: blob.size ? undefined : 'emptyVideo',
    blob,
    mime,
    bytes: blob.size,
    frames: frames.length,
    width,
    height,
    ms: Math.round((frames.length + 2) * tick)
  };
}
