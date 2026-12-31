// The image proxy that runs on the user's own Worker. There is no key in this file and none on the
// device: the Worker holds the credential, so the browser only sends a prompt.
//
// Measured 31 Dec 2026 from this machine, with curl against the live Worker:
//   POST /image {prompt} -> 1150 · 1250 · 2250 ms, flux-1-schnell, 1024×1024 JPEG, 302,997 bytes, no logo.
//   {prompt, seed} -> HTTP 502: the model's schema rejects `seed`, so this client never sends it.
//   {prompt, steps} -> rejected as well; only `prompt` (and an optional `model`) are safe.
//   Wrong Origin -> HTTP 403 {"error":"origin_not_allowed"}.
//   The Worker allows 30 requests/minute/IP.
export const PROXY_BASE = 'https://pixexls-ai-proxy.mh4033681.workers.dev';
// The Worker's free allowance is 10,000 neurons/day and one flux image costs about 259, so the real
// ceiling is ~38 images. The counter shows 35 to leave a margin instead of promising the last 3.
export const DAILY_IMAGES = 35;
const STORE_KEY = 'pixexls.proxy.images.v1';

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function read() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; }
}
function write(v) { try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch { /* private mode */ } }

// How many images are left today. The count is local: it cannot see other devices on the same Worker.
export function quota(now = new Date()) {
  const day = dayKey(now);
  const all = read();
  const used = all.day === day ? Number(all.used) || 0 : 0;
  return { day, used, limit: DAILY_IMAGES, left: Math.max(0, DAILY_IMAGES - used), approximate: true };
}

export function recordImage(now = new Date()) {
  const q = quota(now);
  write({ day: q.day, used: q.used + 1 });
  return quota(now);
}

export function resetQuota() { try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ } }

// One image from a prompt. Returns a data URL on success, and on failure a reason plus the words the
// person should see — never a bare status code.
export async function generateViaProxy(prompt, { fetchImpl, timeoutMs = 90000, model, now = new Date() } = {}) {
  const text = String(prompt || '').trim();
  if (!text) return { ok: false, reason: 'emptyPrompt', message: 'اكتب وصف الأول.' };
  const q = quota(now);
  if (q.left <= 0) {
    return { ok: false, reason: 'quota', message: `خلص حد الصور المجاني النهاردة (${q.limit} صورة). بكرة يتجدّد.`, quota: q };
  }
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!f) return { ok: false, reason: 'network', message: 'المتصفح مش قادر يتصل.' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await f(`${PROXY_BASE}/image`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(model ? { prompt: text, model } : { prompt: text }),
      signal: ctrl ? ctrl.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (res.status === 429) {
      return { ok: false, reason: 'rateLimited', message: 'السيرفر مسموح له ٣٠ طلب في الدقيقة — استنى دقيقة وجرّب تاني.' };
    }
    if (res.status === 403) {
      return { ok: false, reason: 'originNotAllowed', message: 'الطلب جاي من أصل غير مسموح — السيرفر بيقبل من موقع بيكسلز بس.' };
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok || !body || body.ok === false) {
      const detail = String(body && (body.detail || body.error) || '');
      if (/NSFW|content/i.test(detail)) {
        return { ok: false, reason: 'refused', message: 'الوصف اترفض من المزوّد — غيّر الوصف وجرّب.' };
      }
      return { ok: false, reason: 'proxyError', message: `السيرفر رجّع ${res.status}${detail ? ` — ${detail.slice(0, 80)}` : ''}` };
    }
    const b64 = body?.result?.image;
    if (!b64 || typeof b64 !== 'string') return { ok: false, reason: 'noImage', message: 'السيرفر رجّع رد من غير صورة.' };
    const dataUrl = `data:image/jpeg;base64,${b64}`;
    const bytes = Math.floor((b64.length * 3) / 4);
    const after = recordImage(now);
    return { ok: true, dataUrl, bytes, width: 1024, height: 1024, ms: Number(body.ms) || 0, model: body.model || '', provider: 'proxy', quota: after };
  } catch (err) {
    if (timer) clearTimeout(timer);
    const why = String(err && err.message || err);
    return { ok: false, reason: /abort/i.test(why) ? 'timeout' : 'network', message: /abort/i.test(why) ? 'السيرفر اتأخر — جرّب تاني.' : 'مفيش اتصال بالسيرفر — جرّب تاني.' };
  }
}

// What the Worker says it can do. No key leaves the browser for this call.
export async function proxyHealth({ fetchImpl, timeoutMs = 15000 } = {}) {
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!f) return { ok: false, reason: 'network' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await f(`${PROXY_BASE}/health`, { signal: ctrl ? ctrl.signal : undefined });
    if (timer) clearTimeout(timer);
    if (!res.ok) return { ok: false, reason: 'httpError', status: res.status };
    const j = await res.json();
    return { ok: true, imageModel: j.image_model || '', textModel: j.text_model || '', models: j.models || [] };
  } catch {
    if (timer) clearTimeout(timer);
    return { ok: false, reason: 'network' };
  }
}
