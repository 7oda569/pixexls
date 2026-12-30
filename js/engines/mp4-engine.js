// MP4 export — real H.264 in an MP4 container, encoded in the browser by ffmpeg.wasm.
// Why the download: the browser cannot write H.264 by itself, so a compiled ffmpeg
// (WebAssembly) does it. The engine is ~33 MB and is fetched the first time someone
// exports an MP4, then cached by the browser. WebM (no download) stays the default.
// The ffmpeg.wasm wrapper (MIT, © Jerome Wu) is vendored in js/vendor/ffmpeg so its
// worker is same-origin; only the 33 MB core and wasm are fetched from the CDN.
import { jobStart, jobPatch, jobClear, framesClear, jobFrames, framePut, yieldToUi, lastError } from './export-job.js';
import { coverageOf, judgeFrames } from './frame-coverage.js';

// Resolved against the page, not the module: the same code has to work unbundled and inside the
// single-file build, where import.meta.url points at the bundle.
const FFMPEG_ESM = new URL('js/vendor/ffmpeg/index.js', document.baseURI).href;
const FFMPEG_WORKER = new URL('js/vendor/ffmpeg/worker.js', document.baseURI).href;
// The core and the helper library are served from this origin too (req. 332 follow-up): with them
// local, the Content Security Policy lists no external script origin at all. They are still only
// fetched when someone exports an MP4 — opening the editor downloads none of it.
const CORE_ESM = new URL('js/vendor/ffmpeg/core', document.baseURI).href;
const UTIL_ESM = new URL('js/vendor/ffmpeg/util', document.baseURI).href;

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
    // The core is ~35 MB. A plain toBlobURL gives no idea how far it got, so the wasm comes down
    // through a reader that reports progress: on a phone plan the user deserves to see it move.
    const fetchWithProgress = async (url, mime, onPct) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`fetch ${res.status}`);
      const total = Number(res.headers.get('content-length')) || 0;
      if (!res.body || !res.body.getReader) return toBlobURL(url, mime);
      const reader = res.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        // Report on every chunk: some CDNs answer without a content-length, and a download that
        // says nothing until it finishes is the thing we are fixing.
        onPct?.(total ? Math.min(0.99, got / total) : null, got, total);
      }
      const blob = new Blob(chunks, { type: mime });
      onPct?.(1, got, total || got);
      return URL.createObjectURL(blob);
    };
    // The core is ~35 MB. It is fetched once and kept in Cache Storage, so the second export starts
    // straight into encoding instead of downloading the engine again on the user's data plan.
    const CORE_CACHE = 'pixexls-ffmpeg-core-v1';
    const cachedCore = async (url, mime, onPct) => {
      try {
        if (typeof caches !== 'undefined') {
          const cache = await caches.open(CORE_CACHE);
          const hit = await cache.match(url);
          if (hit) {
            const blob = await hit.blob();
            if (blob && blob.size > 1024) {
              onStatus?.('cached', { bytes: blob.size });
              return URL.createObjectURL(blob);
            }
          }
        }
      } catch { /* no cache storage (private mode): fall through to the network */ }
      const objectUrl = await fetchWithProgress(url, mime, onPct);
      try {
        if (typeof caches !== 'undefined') {
          const blob = await (await fetch(objectUrl)).blob();
          const cache = await caches.open(CORE_CACHE);
          await cache.put(url, new Response(blob, { headers: { 'content-type': mime } }));
        }
      } catch { /* caching is an optimisation, never a blocker */ }
      return objectUrl;
    };
    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(`${CORE_ESM}/ffmpeg-core.js`, 'text/javascript'),
      cachedCore(`${CORE_ESM}/ffmpeg-core.wasm`, 'application/wasm', (pct, got, total) => {
        onStatus?.('downloading', { pct, got, total });
      })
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
// Past this many output frames the job keeps its settings but not its frames: 900 frames is
// 30 s at 30 fps, roughly 45 MB of PNGs in IndexedDB. Beyond it a resume re-renders.
const MAX_PERSISTED_FRAMES = 900;

function frameName(i) {
  return `f${String(i).padStart(4, '0')}.png`;
}

// What the timeline becomes at export time: for every timeline frame, how many output samples
// it gets, when each sample sits on the timeline, and how long each one lasts.
function buildPlan(store, scale) {
  const frames = store.frames();
  const base = store.doc;
  const width = Math.max(2, Math.round(base.width * scale));
  const height = Math.max(2, Math.round(base.height * scale));
  const totalMs = frames.reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0);
  const fps = Math.max(1, Math.min(OUT_FPS, Math.floor((MAX_OUT_FRAMES * 1000) / Math.max(1, totalMs))));
  const perFrame = [];
  const delays = [];
  let clockMs = 0;
  for (let i = 0; i < frames.length; i++) {
    const delay = Math.max(20, Number(frames[i].duration) || 200);
    const samples = Math.max(1, Math.round((delay / 1000) * fps));
    const stepMs = delay / samples;
    perFrame.push({ index: i, delay, samples, stepMs, startMs: clockMs });
    for (let k = 0; k < samples; k++) delays.push(stepMs);
    clockMs += delay;
  }
  return { frames, width, height, fps, perFrame, delays, total: delays.length, totalMs };
}

// Which document a frame is rendered from. A timeline frame carries the snapshot taken when it was
// created; if the design was empty at that moment the snapshot stays empty for ever, and every export
// came out black no matter what the user drew afterwards. The live document wins whenever it has
// content the snapshot does not.
export function frameDocument(store, snap) {
  const live = store?.doc;
  const snapLayers = (snap && Array.isArray(snap.layers)) ? snap.layers.length : 0;
  const liveLayers = (live && Array.isArray(live.layers)) ? live.layers.length : 0;
  if (liveLayers > snapLayers) return { doc: live, source: 'live' };
  return { doc: snap, source: 'snapshot' };
}

// Render every output frame straight into ffmpeg's file system, checkpoint it, then hand the
// page a turn. Nothing is kept in a JS array: a 30 s export used to hold 300 PNGs in memory.
async function renderFrames(ffmpeg, store, plan, { onProgress, jobId = null, startIndex = 0, signal } = {}) {
  const { width, height } = plan;
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  const { preloadSceneImages } = await import('./scene3d-layer.js');
  const { carryLayerMotion } = await import('./keyframe-engine.js');
  const { renderDocument } = await import('./render-engine.js');
  const { validateDocument } = await import('./document-engine.js');
  let done = startIndex;
  let persisted = 0;
  let first = 0;
  // A frame that paints the background and nothing else is a failed frame, not a black one to ship.
  // The export used to write those to ffmpeg and report success, so the file was valid, 1080x1080,
  // H.264 — and entirely black.
  let emptyFrames = 0;
  const coverageList = [];
  let firstRenderError = '';
  let snapshotRejected = 0;
  let usedLive = 0;
  for (const fr of plan.perFrame) {
    const firstIndex = first;
    first += fr.samples;
    if (firstIndex + fr.samples <= startIndex) continue; // rendered before the reload
    let doc = null;
    try {
      const pick = frameDocument(store, plan.frames[fr.index].snap);
      if (pick.source === 'live') usedLive += 1;
      doc = validateDocument(JSON.parse(JSON.stringify(pick.doc)));
      // Keys (and a 3D layer's motion) live on the live document, so carry them onto this
      // snapshot — otherwise a frame saved before the keys existed would export as a still.
      carryLayerMotion(store.doc.layers, doc);
      // A 3D layer's textures are data URLs: decode them once for this frame's snapshot.
      await preloadSceneImages(doc.layers || []);
    } catch (e) {
      doc = null;
      snapshotRejected += 1;
      if (!firstRenderError) firstRenderError = `snapshot: ${String((e && e.message) || e).slice(0, 120)}`;
    }
    const hasContent = () => {
      try {
        const d = ctx.getImageData(0, 0, width, height).data;
        const step = Math.max(4, Math.floor(d.length / 4 / 4000) * 4);
        for (let i = 0; i < d.length; i += step) {
          if (d[i] > 6 || d[i + 1] > 6 || d[i + 2] > 6) return true;
        }
        return false;
      } catch { return true; }
    };
    for (let k = 0; k < fr.samples; k++) {
      const idx = firstIndex + k;
      if (idx < startIndex) continue;
      if (signal && signal.aborted) throw new Error('aborted');
      const at = fr.startMs + k * fr.stepMs;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      try {
        if (!doc) throw new Error(firstRenderError || 'noDoc');
        renderDocument(doc, ctx, { scale: Math.min(width / doc.width, height / doc.height), timeMs: at });
      } catch (e) {
        if (!firstRenderError) firstRenderError = String((e && e.message) || e);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
      }
      try {
        const cov = coverageOf(ctx.getImageData(0, 0, width, height).data);
        coverageList.push(cov);
        if (cov < 0.001) emptyFrames += 1;
      } catch {
        coverageList.push(1);
        if (!hasContent()) emptyFrames += 1;
      }
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      // Checkpoint first, ffmpeg second: writeFile transfers the buffer to its worker, and a
      // transferred ArrayBuffer is detached, so a clone for IndexedDB afterwards comes back empty.
      if (jobId) { await framePut(jobId, idx, bytes); persisted += 1; }
      await ffmpeg.writeFile(frameName(idx), bytes);
      done = idx + 1;
      onProgress?.(done, plan.total);
      // The turn that keeps the page alive: a click lands here instead of after the export.
      await yieldToUi();
    }
  }
  return { done, persisted, emptyFrames, firstRenderError, snapshotRejected, usedLive, coverageList };
}

// Frames -> MP4 blob. Honest limits: no audio, and the first run downloads the engine.
export async function exportFramesMp4(store, { scale = 1, fps = 15, crf = 26, onStatus, onProgress, resumeJob = null, signal } = {}) {
  const frames = store.frames();
  if (!frames.length) return { ok: false, reason: 'noFrames' };
  // CRF is x264's own quality dial: lower is better and bigger. 18 is visually lossless, 32 is a
  // small file for a quick share.
  const quality = Math.max(12, Math.min(40, Math.round(Number(crf) || 26)));
  const plan = buildPlan(store, scale);
  let job = resumeJob || null;
  const persist = plan.total <= MAX_PERSISTED_FRAMES;
  if (!job) {
    job = await jobStart({
      kind: 'mp4',
      params: { scale, crf: quality, width: plan.width, height: plan.height, fps: plan.fps, total: plan.total, timelineMs: Math.round(plan.totalMs), name: store.doc.name || '' }
    });
    if (job) await framesClear(job.id); // a fresh run never inherits another run's frames
  }
  const jobId = job && persist ? job.id : null;
  let ffmpeg;
  try {
    ffmpeg = await loadMp4Engine(onStatus);
  } catch (err) {
    await jobPatch(job && job.id, { status: 'failed', error: 'engineUnavailable' });
    return { ok: false, reason: 'engineUnavailable', message: String(err && err.message || err) };
  }
  // Resume: the frames that were already rendered go back into ffmpeg's file system, and the
  // loop picks up at the next one instead of at zero.
  let startIndex = 0;
  if (resumeJob && persist) {
    const saved = await jobFrames(job.id);
    for (const row of saved) {
      try { await ffmpeg.writeFile(frameName(row.index), row.bytes); } catch { /* re-rendered below */ }
      startIndex = Math.max(startIndex, row.index + 1);
    }
    onProgress?.(startIndex, plan.total);
  }
  let paintedCount;
  let renderedCoverage = [];
  let persistedFrames = 0;
  let emptyFrames = 0;
  let firstRenderError = '';
  let usedLive = 0;
  try {
    const rendered = await renderFrames(ffmpeg, store, plan, { onProgress, jobId, startIndex, signal });
    paintedCount = rendered.done;
    persistedFrames = rendered.persisted;
    emptyFrames = rendered.emptyFrames || 0;
    firstRenderError = rendered.firstRenderError || '';
    usedLive = rendered.usedLive || 0;
    renderedCoverage = rendered.coverageList || [];
  } catch (err) {
    const aborted = String(err && err.message) === 'aborted';
    await jobPatch(job && job.id, { status: aborted ? 'paused' : 'failed', done: startIndex, error: String(err && err.message || err).slice(0, 200) });
    return { ok: false, reason: aborted ? 'aborted' : 'renderFailed', message: String(err && err.message || err) };
  }
  // Every frame came out as background: the file would be valid, the right size, H.264 — and black.
  // That is not an export, and the caller has to say so instead of reporting success.
  // Coverage, not just "every frame is black": a design that lost its images but kept one line of
  // text used to pass as a successful export. The reference is the document's own best frame, so a
  // frame keeping under a quarter of it is reported instead of written into an H.264 file.
  const verdict = judgeFrames(renderedCoverage, Math.max(0, ...(renderedCoverage || [])));
  if (paintedCount > 0 && (emptyFrames >= paintedCount || verdict.emptyRender)) {
    const why = firstRenderError || verdict.reason || 'every frame rendered as background';
    await jobPatch(job && job.id, { status: 'failed', done: paintedCount, error: why });
    return { ok: false, reason: 'emptyRender', message: why, frames: paintedCount, coverage: renderedCoverage };
  }
  await jobPatch(job && job.id, { status: 'encoding', done: plan.total, total: plan.total });
  onStatus?.('encoding');
  try {
    // Every output frame is already in ffmpeg's file system: the renderer wrote it as it
    // painted, which is also why nothing is held in memory here.
    // Every frame is written once, and the timeline list gives each one its OWN duration.
    // Averaging the delays (the old way) made a 3.4 s timeline come out as 5 s whenever the
    // frames were uneven, so the list below is what the encoder reads instead of a fixed fps.
    const listLines = [];
    for (let i = 0; i < plan.delays.length; i++) {
      const secs = Math.max(0.02, plan.delays[i] / 1000);
      listLines.push(`file '${frameName(i)}'`, `duration ${secs.toFixed(3)}`);
    }
    // The concat demuxer ignores the last duration unless the last file appears again.
    listLines.push(`file '${frameName(plan.delays.length - 1)}'`);
    await ffmpeg.writeFile('frames.txt', new TextEncoder().encode(listLines.join('\n') + '\n'));
    const rate = plan.fps || OUT_FPS;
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
      // A 0.4s soundtrack used to cut a 0.6s animation down to 0.4s, because -shortest stopped at the
      // shorter stream. Pad the mixed audio to the timeline length first, then -shortest ends on the
      // video. A bare apad never ends (it pads forever), so it carries an explicit duration.
      const timelineSec = plan.delays.reduce((sum, d) => sum + Math.max(0.02, d / 1000), 0);
      filters.push(`${labels}amix=inputs=${written.length}:duration=longest:dropout_transition=0,apad=pad_dur=${timelineSec.toFixed(3)}[aout]`);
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
    // The concat list holds the last frame one period past the timeline so its duration sticks, which
    // left the file ~2 frames long (667ms for 600ms of frames). Cap the video at the planned count so
    // the length matches the timeline exactly; `-t` is not usable here (this build cuts the concat).
    args.push('-frames:v', String(Math.max(1, plan.delays.length)));
    args.push('-movflags', '+faststart', 'out.mp4');
    await ffmpeg.exec(args);
    const data = await ffmpeg.readFile('out.mp4');
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    try { await ffmpeg.deleteFile('frames.txt'); } catch { /* ignore */ }
    for (let i = 0; i < plan.delays.length; i++) {
      try { await ffmpeg.deleteFile(frameName(i)); } catch { /* ignore */ }
    }
    await jobClear(job && job.id);
    for (const w of written) { try { await ffmpeg.deleteFile(w.name); } catch { /* ignore */ } }
    return {
      ok: true,
      blob: new Blob([bytes], { type: 'video/mp4' }),
      bytes: bytes.length,
      width: plan.width,
      height: plan.height,
      frames: plan.delays.length,
      resumedFrom: startIndex,
      rendered: paintedCount,
    coverage: renderedCoverage,
      emptyFrames,
      renderedFrom: usedLive ? 'live' : 'snapshot',
      persisted: persistedFrames,
      jobError: lastError || '',
      fps: rate
    };
  } catch (err) {
    await jobPatch(job && job.id, { status: 'failed', error: String(err && err.message || err).slice(0, 200) });
    return { ok: false, reason: 'encodeFailed', message: String(err && err.message || err) };
  }
}
