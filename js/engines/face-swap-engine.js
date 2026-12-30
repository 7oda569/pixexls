// Face swap — two photos in, one swapped photo out, through a free Gradio Space.
// Three calls: upload both files, start the job, then listen to the job's SSE stream for the result.
// Nothing here touches the DOM, so the whole flow can be tested against a stand-in server.

// Two Gradio Spaces, both free and keyless. They are not interchangeable: the primary takes six
// arguments and picks a model, the backup takes only the two images. Each space carries its own
// endpoint name and its own body builder so neither is sent the other's shape.
export const FACE_SPACES = {
  primary: {
    id: 'primary',
    url: 'https://v0pr0s-comfyui-reactor-fast-face-swap-cpu.hf.space',
    endpoint: 'generate_image',
    note: 'hyperSwap + GPEN — أفضل جودة، ٨٠–١٠٠ ثانية',
    build: ({ sourcePath, targetPath, swapModel, enhancer, targetIndex, restore }) => [
      { path: sourcePath },
      { path: targetPath },
      String(Math.max(0, Math.min(4, Number(targetIndex) || 0))),
      swapModel,
      enhancer,
      Number(restore)
    ]
  },
  backup: {
    id: 'backup',
    url: 'https://tonyassi-face-swap.hf.space',
    endpoint: 'swap_faces',
    note: 'احتياطي أسرع وأقل جودة (٧ ثواني في القياس)',
    build: ({ sourcePath, targetPath }) => [{ path: sourcePath }, { path: targetPath }]
  }
};

// The filenames the Space's dropdowns carry, read from its own /gradio_api/info on 2026-12-28:
// target_index is a text choice '0'..'4', swap_model is one of four .onnx files, and face restore
// is either 'none' or 'GPEN-BFR-512.onnx' with a strength from 0 to 1.
export const SWAP_MODELS = [
  { id: 'quality', swap: 'hyperswap_1b_256.onnx', enhancer: 'GPEN-BFR-512.onnx', ar: 'جودة (أبطأ ~٩٠ ثا)', en: 'Quality (slower ~90s)' },
  { id: 'fast', swap: 'inswapper_128.onnx', enhancer: 'GPEN-BFR-512.onnx', ar: 'أسرع (~٣٠ ثا)', en: 'Faster (~30s)' }
];

const API = (space) => `${space.replace(/\/$/, '')}/gradio_api`;

// The servers are settings, not constants: a Space can be swapped from the settings panel without
// touching code. A custom Space is asked for its own API first, so the body matches its arguments
// instead of being guessed from the built-in one.
const PREF_KEY = 'pixexls.faceSwap.spaces';
const INFO_KEY = 'pixexls.faceSwap.api';

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; } catch { return fallback; }
}

export function readSpacePrefs() {
  const saved = readJson(PREF_KEY, {});
  return {
    primary: saved.primary || FACE_SPACES.primary.url,
    backup: saved.backup || FACE_SPACES.backup.url
  };
}

export function saveSpacePrefs({ primary, backup }) {
  const clean = {
    primary: String(primary || '').trim() || FACE_SPACES.primary.url,
    backup: String(backup || '').trim() || FACE_SPACES.backup.url
  };
  try { localStorage.setItem(PREF_KEY, JSON.stringify(clean)); } catch { /* private mode */ }
  return clean;
}

export function resetSpacePrefs() {
  try { localStorage.removeItem(PREF_KEY); localStorage.removeItem(INFO_KEY); } catch { /* ignore */ }
  return readSpacePrefs();
}

// The spaces in the order they will be tried, with any saved URL taking the built-in one's place.
export function resolveSpaces() {
  const prefs = readSpacePrefs();
  const out = {};
  for (const [id, def] of Object.entries(FACE_SPACES)) {
    const url = prefs[id] || def.url;
    out[id] = { ...def, url, custom: url !== def.url };
  }
  return out;
}

// Ask a Space what it offers: one named endpoint, and how many arguments it wants. Cached, because
// the answer does not change between two swaps in a row.
export async function discoverSpace(url) {
  const cache = readJson(INFO_KEY, {});
  if (cache[url] && cache[url].endpoint) return { ok: true, ...cache[url], cached: true };
  try {
    const res = await fetch(`${API(url)}/info`, { referrerPolicy: 'no-referrer' });
    if (!res.ok) return { ok: false, reason: `info${res.status}` };
    const info = await res.json();
    const endpoints = Object.keys(info?.named_endpoints || {});
    if (!endpoints.length) return { ok: false, reason: 'infoNoEndpoint' };
    const endpoint = endpoints[0].replace(/^\//, '');
    const args = (info.named_endpoints[endpoints[0]].parameters || []).length;
    const found = { endpoint, args };
    cache[url] = found;
    try { localStorage.setItem(INFO_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
    return { ok: true, ...found, cached: false };
  } catch {
    return { ok: false, reason: 'infoNetwork' };
  }
}

// A custom Space gets a body built from its own argument count: two images, or the full six.
export function spaceFor(space, api) {
  if (!api || !api.endpoint) return space;
  if (api.args <= 2) {
    return { ...space, endpoint: api.endpoint, build: ({ sourcePath, targetPath }) => [{ path: sourcePath }, { path: targetPath }] };
  }
  return { ...space, endpoint: api.endpoint };
}

function randomId() {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 1) Upload one file; Gradio answers with the temporary path to reference in the job body.
export async function uploadImage(space, blob, filename = 'image.png') {
  const form = new FormData();
  form.append('files', blob, filename);
  const res = await fetch(`${API(space)}/upload?upload_id=${randomId()}`, { method: 'POST', body: form });
  if (!res.ok) return { ok: false, reason: `upload${res.status}` };
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  const path = Array.isArray(data) ? data[0] : (typeof data === 'string' ? data : null);
  if (!path) return { ok: false, reason: 'uploadNoPath' };
  return { ok: true, path };
}

// 2) Start the job: the body is the Space's positional argument list, in its own order.
export async function startSwap(space, { sourcePath, targetPath, swapModel, enhancer, targetIndex = 0, restore = 0.7 } = {}) {
  const cfg = typeof space === 'string' ? { url: space, endpoint: 'generate_image' } : space;
  const build = cfg.build || ((a) => [
    { path: a.sourcePath },
    { path: a.targetPath },
    String(Math.max(0, Math.min(4, Number(a.targetIndex) || 0))),
    a.swapModel,
    a.enhancer,
    Number(a.restore)
  ]);
  const body = { data: build({ sourcePath, targetPath, swapModel, enhancer, targetIndex, restore }) };
  const res = await fetch(`${API(cfg.url)}/call/${cfg.endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) return { ok: false, reason: `call${res.status}`, status: res.status };
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!data || !data.event_id) return { ok: false, reason: 'noEventId' };
  return { ok: true, eventId: data.event_id, sent: body.data };
}

// 3) Listen to the job stream until it says complete, and pull the image URL out of the result.
export async function awaitResult(space, eventId, { timeoutMs = 180000, onProgress, signal, endpoint = 'generate_image' } = {}) {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  if (signal) signal.addEventListener('abort', () => ctrl.abort(), { once: true });
  try {
    const res = await fetch(`${API(space)}/call/${endpoint}/${eventId}`, { signal: ctrl.signal });
    if (!res.ok || !res.body) return { ok: false, reason: `stream${res.status}` };
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let event = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut = buffer.indexOf('\n\n');
      while (cut !== -1) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) {
            const raw = line.slice(5).trim();
            if (event === 'complete') {
              let data = null;
              try { data = JSON.parse(raw); } catch { data = null; }
              const first = Array.isArray(data) ? data[0] : data;
              const url = first?.url || first?.path || (typeof first === 'string' ? first : null);
              if (!url) return { ok: false, reason: 'resultNoUrl', raw: raw.slice(0, 120) };
              return { ok: true, url, ms: Date.now() - started };
            }
            if (event === 'error') return { ok: false, reason: 'jobError', detail: raw.slice(0, 160) };
          }
        }
        cut = buffer.indexOf('\n\n');
      }
      if (onProgress) onProgress({ ms: Date.now() - started });
    }
    return { ok: false, reason: 'streamEnded' };
  } catch (err) {
    return { ok: false, reason: err?.name === 'AbortError' ? 'timeout' : 'network', detail: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

// Phone photos are 12+ megapixels and a free Space does not want them: shrink the long side to
// 1600 px before upload. Anything already small, or any browser without canvas, goes as it is.
export async function shrinkImage(blob, maxSide = 1600) {
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return { blob, shrunk: false };
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (!(scale < 1)) return { blob, shrunk: false, width: bmp.width, height: bmp.height };
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const out = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92));
    if (!out) return { blob, shrunk: false };
    return { blob: out, shrunk: true, width: w, height: h, from: blob.size, to: out.size };
  } catch {
    return { blob, shrunk: false };
  }
}

export async function downloadResult(url) {
  const res = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!res.ok) return { ok: false, reason: `download${res.status}` };
  const blob = await res.blob();
  return { ok: true, blob };
}

// The whole flow with one retry, because the free Space sleeps: a 503 or a dropped stream usually
// works on the second try, and the caller gets a real error only when it does not.
export async function runFaceSwap({ sourceBlob, targetBlob, model = 'quality', targetIndex = 0, restore = 0.7, onProgress, onStage, spaces = FACE_SPACES, timeoutMs = 180000 } = {}) {
  const chosen = SWAP_MODELS.find((m) => m.id === model) || SWAP_MODELS[0];
  const started = Date.now();
  // Shrink before the first upload so the free Space is not handed a 12-megapixel phone photo.
  const prepSource = await shrinkImage(sourceBlob);
  const prepTarget = await shrinkImage(targetBlob);
  sourceBlob = prepSource.blob;
  targetBlob = prepTarget.blob;
  const shrunk = { source: prepSource.shrunk, target: prepTarget.shrunk, sourceFrom: prepSource.from || null, sourceTo: prepSource.to || null };
  const attempts = [];
  const resolved = spaces === FACE_SPACES ? resolveSpaces() : spaces;
  const order = [resolved.primary, resolved.backup].filter(Boolean);
  for (const space of order) {
    let target = space;
    if (space.custom) {
      const api = await discoverSpace(space.url);
      if (!api.ok) { attempts.push({ space: space.id, attempt: 0, reason: api.reason }); continue; }
      target = spaceFor(space, api);
    }
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      if (onStage) onStage({ space: space.id, attempt, stage: 'upload' });
      const src = await uploadImage(target.url, sourceBlob, 'source.png');
      if (!src.ok) { attempts.push({ space: space.id, attempt, reason: src.reason }); continue; }
      const tgt = await uploadImage(target.url, targetBlob, 'target.png');
      if (!tgt.ok) { attempts.push({ space: space.id, attempt, reason: tgt.reason }); continue; }
      if (onStage) onStage({ space: space.id, attempt, stage: 'run' });
      const job = await startSwap(target, { sourcePath: src.path, targetPath: tgt.path, swapModel: chosen.swap, enhancer: chosen.enhancer, targetIndex, restore });
      if (!job.ok) {
        attempts.push({ space: space.id, attempt, reason: job.reason });
        if (job.reason === 'call503' || job.reason === 'call502') continue;
        break;
      }
      const done = await awaitResult(target.url, job.eventId, { timeoutMs, onProgress, endpoint: target.endpoint });
      if (!done.ok) {
        attempts.push({ space: space.id, attempt, reason: done.reason, detail: done.detail });
        // The space answered and refused the job itself (no face, handler error): another try on the
        // same space gives the same answer, so move on to the next one instead.
        if (done.reason === 'jobError') break;
        continue;
      }
      const file = await downloadResult(done.url);
      if (!file.ok) { attempts.push({ space: space.id, attempt, reason: file.reason }); continue; }
      return { ok: true, blob: file.blob, url: done.url, ms: Date.now() - started, attempts, space: space.id, model: chosen.id, spaceNote: space.note || '', shrunk };
    }
  }
  return { ok: false, reason: attempts.length ? attempts[attempts.length - 1].reason : 'noSpace', attempts, ms: Date.now() - started, shrunk };
}

// What the user reads when it fails. The Space sleeping is the common case, so it says so.
export function failureMessage(reason, ar = true) {
  const map = {
    call503: ar ? 'السيرفر نايم، بيصحى دلوقتي — جرّب تاني بعد شوية.' : 'The server is asleep and waking up — try again shortly.',
    call502: ar ? 'السيرفر ماردّش — جرّب تاني.' : 'The server did not answer — try again.',
    timeout: ar ? 'خد وقت أطول من المسموح — جرّب الجودة الأسرع.' : 'Took longer than allowed — try the faster setting.',
    network: ar ? 'مشكلة شبكة.' : 'Network problem.',
    jobError: ar ? 'السيرفر رفض العملية (ممكن الصورة مافيهاش وش واضح).' : 'The server refused the job (maybe no clear face in the photo).',
    resultNoUrl: ar ? 'السيرفر خلّص بس مارجّعش صورة.' : 'The job finished without an image.',
    upload413: ar ? 'الصورة كبيرة — صغّرها وجرّب.' : 'Image too large — shrink it and retry.'
  };
  return map[reason] || (ar ? `فشل: ${reason}` : `Failed: ${reason}`);
}
