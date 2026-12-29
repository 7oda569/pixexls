// MP4 export — real H.264 in an MP4 container, encoded in the browser by ffmpeg.wasm.
// Why the download: the browser cannot write H.264 by itself, so a compiled ffmpeg
// (WebAssembly) does it. The engine is ~33 MB and is fetched the first time someone
// exports an MP4, then cached by the browser. WebM (no download) stays the default.
// The ffmpeg.wasm wrapper (MIT, © Jerome Wu) is vendored in js/vendor/ffmpeg so its
// worker is same-origin; only the 33 MB core and wasm are fetched from the CDN.
const FFMPEG_ESM = new URL('../vendor/ffmpeg/index.js', import.meta.url).href;
const FFMPEG_WORKER = new URL('../vendor/ffmpeg/worker.js', import.meta.url).href;
const CORE_ESM = 'https://unpkg.com/@ffmpeg/core@0.13.0/dist/esm';
const UTIL_ESM = 'https://unpkg.com/@ffmpeg/util@0.13.0/dist/esm';

export const MP4_ENGINE_BYTES = 33.1 * 1024 * 1024;

let enginePromise = null;

export function mp4EngineCached() {
  return !!enginePromise;
}

// Load ffmpeg.wasm once per session. Everything is fetched from the CDN as blob
// URLs, which is what ffmpeg.wasm needs to start its worker from another origin.
export function loadMp4Engine(onStatus) {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    onStatus?.('downloading');
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
      import(/* @vite-ignore */ FFMPEG_ESM),
      import(/* @vite-ignore */ `${UTIL_ESM}/index.js`)
    ]);
    const ffmpeg = new FFmpeg();
    onStatus?.('starting');
    // The class worker has to be a blob URL too: a Worker cannot be started from
    // another origin, so fetching it and handing over a blob is the supported way.
    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(`${CORE_ESM}/ffmpeg-core.js`, 'text/javascript'),
      toBlobURL(`${CORE_ESM}/ffmpeg-core.wasm`, 'application/wasm')
    ]);
    // The worker itself stays a same-origin URL: it imports its own sibling modules,
    // which a blob URL would break.
    await ffmpeg.load({ coreURL, wasmURL, classWorkerURL: FFMPEG_WORKER });
    onStatus?.('ready');
    return ffmpeg;
  })().catch((err) => {
    enginePromise = null;
    throw err;
  });
  return enginePromise;
}

// One PNG per OUTPUT frame, not per timeline frame: a moving 3D layer only becomes real motion in
// the video when the exporter samples the timeline 30 times a second. Total output frames are
// capped so a long timeline cannot eat the tab's memory.
const OUT_FPS = 30;
const MAX_OUT_FRAMES = 3000;

async function framePngBytes(store, scale, onProgress) {
  const frames = store.frames();
  const base = store.doc;
  const width = Math.max(2, Math.round(base.width * scale));
  const height = Math.max(2, Math.round(base.height * scale));
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  const out = [];
  const { preloadSceneImages } = await import('./scene3d-layer.js');
  const { carryLayerMotion } = await import('./keyframe-engine.js');
  const totalMs = frames.reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0);
  const fps = Math.max(1, Math.min(OUT_FPS, Math.floor((MAX_OUT_FRAMES * 1000) / Math.max(1, totalMs))));
  let clockMs = 0; // where the sample sits on the timeline
  let painted = 0;
  for (let i = 0; i < frames.length; i++) {
    const delay = Math.max(20, Number(frames[i].duration) || 200);
    const samples = Math.max(1, Math.round((delay / 1000) * fps));
    const stepMs = delay / samples;
    let doc = null;
    try {
      const { validateDocument } = await import('./document-engine.js');
      doc = validateDocument(JSON.parse(JSON.stringify(frames[i].snap)));
      // Keys (and a 3D layer's motion) live on the live document, so carry them onto this
      // snapshot — otherwise a frame saved before the keys existed would export as a still.
      carryLayerMotion(store.doc.layers, doc);
      // A 3D layer's textures are data URLs: decode them once for this frame's snapshot.
      await preloadSceneImages(doc.layers || []);
    } catch { doc = null; }
    const { renderDocument } = await import('./render-engine.js');
    for (let k = 0; k < samples; k++) {
      const at = clockMs + k * stepMs;
      try {
        if (!doc) throw new Error('noDoc');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        renderDocument(doc, ctx, { scale: Math.min(width / doc.width, height / doc.height), timeMs: at });
      } catch {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
      }
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), delay: stepMs });
      painted += 1;
      onProgress?.(painted, null);
    }
    clockMs += delay;
  }
  return { frames: out, width, height, fps };
}

// Frames -> MP4 blob. Honest limits: no audio, and the first run downloads the engine.
export async function exportFramesMp4(store, { scale = 1, fps = 15, crf = 26, onStatus, onProgress } = {}) {
  const frames = store.frames();
  if (!frames.length) return { ok: false, reason: 'noFrames' };
  let ffmpeg;
  try {
    ffmpeg = await loadMp4Engine(onStatus);
  } catch (err) {
    return { ok: false, reason: 'engineUnavailable', message: String(err && err.message || err) };
  }
  // CRF is x264's own quality dial: lower is better and bigger. 18 is visually lossless, 32 is a
  // small file for a quick share.
  const quality = Math.max(12, Math.min(40, Math.round(Number(crf) || 26)));
  const painted = await framePngBytes(store, scale, onProgress);
  onStatus?.('encoding');
  try {
    for (let i = 0; i < painted.frames.length; i++) {
      await ffmpeg.writeFile(`f${String(i).padStart(4, '0')}.png`, painted.frames[i].bytes);
    }
    // Every frame is written once, and the timeline list gives each one its OWN duration.
    // Averaging the delays (the old way) made a 3.4 s timeline come out as 5 s whenever the
    // frames were uneven, so the list below is what the encoder reads instead of a fixed fps.
    const listLines = [];
    for (let i = 0; i < painted.frames.length; i++) {
      const secs = Math.max(0.02, painted.frames[i].delay / 1000);
      listLines.push(`file 'f${String(i).padStart(4, '0')}.png'`, `duration ${secs.toFixed(3)}`);
    }
    // The concat demuxer ignores the last duration unless the last file appears again.
    listLines.push(`file 'f${String(painted.frames.length - 1).padStart(4, '0')}.png'`);
    await ffmpeg.writeFile('frames.txt', new TextEncoder().encode(listLines.join('\n') + '\n'));
    const rate = painted.fps || OUT_FPS;
    // Soundtrack: every track is its own input, trimmed, faded and mixed together.
    const tracks = (store.doc.audioTracks && store.doc.audioTracks.length)
      ? store.doc.audioTracks
      : (store.doc.audio && store.doc.audio.src ? [store.doc.audio] : []);
    const written = [];
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      try {
        const m = /^data:(audio\/[^;]+);base64,(.*)$/.exec(t.src || '');
        if (!m) continue;
        const ext = m[1].includes('wav') ? 'wav' : m[1].includes('ogg') ? 'ogg' : m[1].includes('mp4') || m[1].includes('aac') ? 'm4a' : 'mp3';
        const name = `audio${i}.${ext}`;
        const raw = atob(m[2]);
        const bytes = new Uint8Array(raw.length);
        for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
        await ffmpeg.writeFile(name, bytes);
        written.push({ name, track: t, index: i });
      } catch { /* skip this track */ }
    }

    const args = ['-f', 'concat', '-safe', '0', '-i', 'frames.txt'];
    const filters = [];
    for (const w of written) {
      const trimStartS = Math.max(0, (Number(w.track.trimStart) || 0) / 1000);
      if (trimStartS > 0) args.push('-ss', trimStartS.toFixed(3));
      args.push('-i', w.name);
      const trimEndS = w.track.trimEnd == null ? null : Math.max(0, Number(w.track.trimEnd) / 1000);
      const spanS = trimEndS == null ? null : Math.max(0.05, trimEndS - trimStartS);
      const parts = [`volume=${Math.max(0, Math.min(1, Number(w.track.volume ?? 1))).toFixed(3)}`];
      const offsetMs = Math.max(0, Math.min(10000, Number(w.track.offsetMs) || 0));
      if (offsetMs > 0) parts.push(`adelay=${Math.round(offsetMs)}|${Math.round(offsetMs)}`);
      const fadeIn = Math.max(0, (Number(w.track.fadeIn) || 0) / 1000);
      const fadeOut = Math.max(0, (Number(w.track.fadeOut) || 0) / 1000);
      if (fadeIn > 0) parts.push(`afade=t=in:st=0:d=${fadeIn.toFixed(3)}`);
      if (fadeOut > 0 && spanS != null) parts.push(`afade=t=out:st=${Math.max(0, spanS - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`);
      if (spanS != null) parts.push(`atrim=0:${spanS.toFixed(3)}`);
      filters.push(`[${w.index + 1}:a]${parts.join(',')}[a${w.index}]`);
    }
    if (written.length) {
      const labels = written.map((w) => `[a${w.index}]`).join('');
      filters.push(`${labels}amix=inputs=${written.length}:duration=longest:dropout_transition=0[aout]`);
      args.push('-filter_complex', filters.join(';'), '-map', '0:v', '-map', '[aout]');
      args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', String(quality), '-c:a', 'aac', '-b:a', '128k', '-shortest');
    } else {
      args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', String(quality));
    }
    // Honest tail: the concat list holds the last frame one frame-period past the timeline, so
    // the file runs ~0.16 s long on a 3.4 s clip (measured with ffprobe). `-t` is not a fix here:
    // this ffmpeg build cuts the concat input to 0.23 s when it is passed.
    // Output-side frame rate, kept after every input: an -r placed between inputs becomes an
    // input option for the audio track that follows it, and the audio exports failed that way.
    args.push('-fps_mode', 'cfr', '-r', String(rate));
    args.push('-movflags', '+faststart', 'out.mp4');
    await ffmpeg.exec(args);
    const data = await ffmpeg.readFile('out.mp4');
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    try { await ffmpeg.deleteFile('frames.txt'); } catch { /* ignore */ }
    for (let i = 0; i < painted.frames.length; i++) {
      try { await ffmpeg.deleteFile(`f${String(i).padStart(4, '0')}.png`); } catch { /* ignore */ }
    }
    for (const w of written) { try { await ffmpeg.deleteFile(w.name); } catch { /* ignore */ } }
    return {
      ok: true,
      blob: new Blob([bytes], { type: 'video/mp4' }),
      bytes: bytes.length,
      width: painted.width,
      height: painted.height,
      frames: painted.frames.length,
      fps: rate
    };
  } catch (err) {
    return { ok: false, reason: 'encodeFailed', message: String(err && err.message || err) };
  }
}
