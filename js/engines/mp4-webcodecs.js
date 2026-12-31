// MP4 export with no engine to download: the frames are drawn here, encoded by the browser's own
// VideoEncoder (WebCodecs), and packed by our own writer. Zero network, zero key.
import { buildMp4, looksLikeAvcc } from './mp4-writer.js';

export function webcodecsMp4Supported() {
  return typeof window !== 'undefined' && typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function';
}

// A codec string the browser actually accepts. The level has to cover the frame size: 1080×1080 needs
// level 4.0 (…28), 720×720 is fine at 3.1 (…1F). Asking for a level that is too low makes
// isConfigSupported say no, which is how a 1080 export first failed with "noCodec".
const CANDIDATES = [
  'avc1.640028', // high 4.0
  'avc1.4D4028', // main 4.0
  'avc1.42E028', // baseline 4.0
  'avc1.4D401F', // main 3.1
  'avc1.42E01F', // baseline 3.1
  'avc1.4D401E', // main 3.0
  'avc1.42E01E'  // baseline 3.0
];

async function pickCodec(width, height, fps) {
  for (const codec of CANDIDATES) {
    try {
      const support = await window.VideoEncoder.isConfigSupported({ codec, width, height, framerate: fps, bitrate: 4_000_000, avc: { format: 'avc' }, bitrateMode: 'constant' });
      if (support && support.supported) return codec;
    } catch { /* try the next one */ }
  }
  return null;
}

// What the timeline becomes: how many output samples each frame gets, and when.
function planFrames(store, fps) {
  const frames = store.frames();
  const per = [];
  let clockMs = 0;
  for (const fr of frames) {
    const delay = Math.max(20, Number(fr.duration) || 200);
    const count = Math.max(1, Math.round((delay / 1000) * fps));
    for (let i = 0; i < count; i++) {
      per.push({ frame: fr, atMs: clockMs + (delay / count) * i });
    }
    clockMs += delay;
  }
  return { frames, samples: per, totalMs: clockMs };
}

/**
 * Render the timeline and encode it as an MP4.
 * @param {object} store  the editor store
 * @param {object} opts   { scale, fps, bitrate, onProgress }
 * @returns {{ok:boolean, blob?:Blob, bytes?:number, ms?:number, width?:number, height?:number, fps?:number, frames?:number, codec?:string, reason?:string}}
 */
export async function exportMp4WebCodecs(store, { scale = 1, fps = 30, bitrate = 0, onProgress = null } = {}) {
  if (!webcodecsMp4Supported()) return { ok: false, reason: 'noWebCodecs' };
  const started = performance.now();
  const { samples: plan, totalMs } = planFrames(store, fps);
  if (!plan.length) return { ok: false, reason: 'noFrames' };

  const base = store.doc;
  const width = Math.max(2, Math.round((base.width * scale) / 2) * 2); // H.264 wants even dimensions
  const height = Math.max(2, Math.round((base.height * scale) / 2) * 2);
  const codec = await pickCodec(width, height, fps);
  if (!codec) return { ok: false, reason: 'noCodec' };

  const { renderDocument } = await import('./render-engine.js');
  const { validateDocument } = await import('./document-engine.js');
  const { carryLayerMotion } = await import('./keyframe-engine.js');
  const { preloadSceneImages } = await import('./scene3d-layer.js');

  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');

  const chunks = [];
  let avcC = null;
  let encoderError = null;
  const encoder = new window.VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      if (!avcC && meta && meta.decoderConfig && meta.decoderConfig.description) {
        avcC = new Uint8Array(meta.decoderConfig.description);
      }
      chunks.push({ data, key: chunk.type === 'key' });
    },
    error: (e) => { encoderError = e; }
  });

  // The bitrate follows the frame size and the frame rate, not a guess: ~0.1 bits per pixel per frame
  // is a normal web-video budget, and the caller can override it.
  const rate = bitrate || Math.round(width * height * fps * 0.1);
  // A constant bitrate is a ceiling, not a wish: on a detailed photo the quality mode happily spent
  // 7.4 Mbps at 1080 (54 MB a minute), which is more than WhatsApp will take. Constant mode keeps the
  // file in the range the caller asked for, and the app can lower the number when it needs a smaller
  // file for sharing.
  const cfgBase = { codec, width, height, framerate: fps, bitrate: rate, avc: { format: 'avc' } };
  let configured = false;
  for (const extra of [{ bitrateMode: 'constant' }, { latencyMode: 'quality' }, {}]) {
    try {
      const cfg = { ...cfgBase, ...extra };
      const ok = await window.VideoEncoder.isConfigSupported(cfg);
      if (ok && ok.supported) { encoder.configure(cfg); configured = true; break; }
    } catch { /* try the next shape */ }
  }
  if (!configured) encoder.configure(cfgBase);

  const frameDurUs = Math.round(1_000_000 / fps);
  let index = 0;
  // The document used to be deep-cloned once per frame — a 1.5MB JSON round trip, 7.9ms of a 20ms frame
  // for the same picture. It is cloned once now (and once per distinct snapshot), and the per-frame
  // motion is still copied in from the live layers, so animation is unchanged.
  const cloneCache = new WeakMap();
  let baseDoc = null;
  const docFor = (snapshot) => {
    if (!snapshot) {
      if (!baseDoc) baseDoc = validateDocument(JSON.parse(JSON.stringify(store.doc)));
      return baseDoc;
    }
    let cached = cloneCache.get(snapshot);
    if (!cached) {
      cached = validateDocument(JSON.parse(JSON.stringify(snapshot)));
      cloneCache.set(snapshot, cached);
    }
    return cached;
  };
  for (const step of plan) {
    const snapshot = step.frame && step.frame.snap ? step.frame.snap : null;
    try {
      const doc = docFor(snapshot);
      carryLayerMotion(store.doc.layers, doc);
      await preloadSceneImages(doc.layers || []);
      renderDocument(doc, ctx, { scale, withBackground: true, timeMs: step.atMs });
    } catch {
      ctx.clearRect(0, 0, width, height);
    }
    const frame = new window.VideoFrame(cv, { timestamp: index * frameDurUs, duration: frameDurUs });
    encoder.encode(frame, { keyFrame: index % Math.max(1, Math.round(fps * 2)) === 0 });
    frame.close();
    index += 1;
    if (index % 4 === 0) {
      onProgress?.(index, plan.length);
      await new Promise((r) => setTimeout(r, 0)); // let the page breathe between frames
    }
    if (encoderError) break;
  }
  await encoder.flush();
  encoder.close();
  if (encoderError) return { ok: false, reason: 'encodeFailed', message: String(encoderError.message || encoderError) };
  if (!chunks.length) return { ok: false, reason: 'noChunks' };
  if (!avcC) return { ok: false, reason: 'noConfig' };
  if (!looksLikeAvcc(chunks[0].data)) return { ok: false, reason: 'notAvcc' };

  const blob = buildMp4({ width, height, fps, samples: chunks, avcC });
  return {
    ok: true, blob, bytes: blob.size, ms: Math.round(performance.now() - started),
    width, height, fps, frames: chunks.length, codec, timelineMs: totalMs, bitrate: rate,
  };
}
