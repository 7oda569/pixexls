// Import a video clip and cut it: pick a start and an end, get a new file with just that piece.
// Honest about the cost — the browser re-encodes while the clip plays, so a 30-second cut takes
// about 30 seconds, and the output format is whatever this browser can record (WebM in Chrome and
// Firefox, MP4 only where the browser records it).

const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm'
];

export function pickVideoMime() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((t) => window.MediaRecorder.isTypeSupported(t)) || '';
}

export function clampRange(start, end, duration) {
  const total = Number(duration) || 0;
  let a = Math.max(0, Math.min(total, Number(start) || 0));
  let b = Math.max(0, Math.min(total, Number(end) || 0));
  if (b <= a) b = Math.min(total, a + 0.1);
  return { start: Math.round(a * 100) / 100, end: Math.round(b * 100) / 100, length: Math.round((b - a) * 100) / 100 };
}

export function formatTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`;
}

function loadVideo(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.playsInline = true;
    video.src = url;
    const fail = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    video.onerror = fail;
    video.onloadedmetadata = () => resolve({ video, url });
  });
}

export async function readVideoMeta(blob) {
  try {
    const { video, url } = await loadVideo(blob);
    const meta = {
      ok: true,
      duration: Math.round((video.duration || 0) * 100) / 100,
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
      type: blob.type || ''
    };
    URL.revokeObjectURL(url);
    return meta;
  } catch {
    return { ok: false, reason: 'decode' };
  }
}

// Cut [start, end] out of the clip. The video plays from the in-point and the recorder listens to
// it; when the playhead reaches the out-point the recorder stops, so the cut is exactly as long as
// the piece the user picked.
export async function trimVideo(blob, { start = 0, end = null, onProgress, signal } = {}) {
  const mime = pickVideoMime();
  if (!mime) return { ok: false, reason: 'noRecorder' };
  let loaded;
  try {
    loaded = await loadVideo(blob);
  } catch {
    return { ok: false, reason: 'decode' };
  }
  const { video, url } = loaded;
  const range = clampRange(start, end == null ? video.duration : end, video.duration);
  const started = Date.now();
  try {
    await new Promise((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = range.start;
    });
    let stream = null;
    let canvas = null;
    if (typeof video.captureStream === 'function') {
      stream = video.captureStream();
    } else if (typeof video.mozCaptureStream === 'function') {
      stream = video.mozCaptureStream();
    } else {
      // No direct capture: draw the frames onto a canvas and record that (no sound this way).
      canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 360;
      const ctx = canvas.getContext('2d');
      const draw = () => {
        if (!video.paused && !video.ended) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (canvas.__raf) requestAnimationFrame(draw);
        }
      };
      stream = canvas.captureStream(30);
      canvas.__raf = requestAnimationFrame(draw);
    }
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    const finished = new Promise((resolve) => { rec.onstop = resolve; });
    rec.start(120);
    await video.play();
    await new Promise((resolve) => {
      const check = () => {
        if (signal && signal.aborted) { resolve(); return; }
        if (onProgress) onProgress({ current: video.currentTime, start: range.start, end: range.end, progress: Math.min(1, Math.max(0, (video.currentTime - range.start) / range.length)) });
        if (video.currentTime >= range.end - 0.02 || video.ended) { resolve(); return; }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
    video.pause();
    if (canvas && canvas.__raf) cancelAnimationFrame(canvas.__raf);
    rec.stop();
    await finished;
    stream.getTracks().forEach((t) => t.stop());
    const out = new Blob(chunks, { type: mime });
    return { ok: true, blob: out, mime, range, ms: Date.now() - started, bytes: out.size };
  } catch (err) {
    return { ok: false, reason: 'trimFailed', detail: String(err?.message || err) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The frame at a given second, as a PNG data URL — so a still from the clip can go straight into
// the design as an image layer.
export async function frameAt(blob, seconds) {
  let loaded;
  try {
    loaded = await loadVideo(blob);
  } catch {
    return { ok: false, reason: 'decode' };
  }
  const { video, url } = loaded;
  try {
    await new Promise((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = Math.max(0, Math.min(video.duration || 0, Number(seconds) || 0));
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 360;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return { ok: true, dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
  } catch {
    return { ok: false, reason: 'frameFailed' };
  } finally {
    URL.revokeObjectURL(url);
  }
}
