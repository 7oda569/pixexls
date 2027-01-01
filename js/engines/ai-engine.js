// AI seam — the one place a model gets connected.
// Three modes, all honest about what they are:
//   free   — keyless Pollinations for images, no text model at all
//   openai — any OpenAI-compatible endpoint the user configures (key stays in this browser)
//   proxy  — the same endpoint through our own Edge Function, so the key lives in Supabase
//            Secrets and never reaches a browser (see supabase/functions/pixexls-ai)
import { readConfig as pushConfig, deviceToken } from './push-engine.js';
// Right now nothing is connected: the editor never sends anything anywhere, and the
// prompt builder works from its own rules. When a key arrives, an adapter registers
// here and the panels gain a real "enhance with the model" step; nothing else changes.

let adapter = null;

// Register a model adapter: { name, enhance(text, kind) -> Promise<string> }.
export function setModelAdapter(next) {
  adapter = next && typeof next.enhance === 'function' ? next : null;
  return status();
}

export function status() {
  const settings = readSettings();
  const mode = adapter ? 'adapter' : settings.mode === 'proxy' ? 'proxy' : (settings.mode === 'openai' && settings.endpoint) ? 'openai' : 'none';
  return {
    connected: mode !== 'none',
    provider: adapter ? String(adapter.name || 'model') : mode === 'proxy' ? 'pixexls-server' : mode === 'openai' ? 'openai-compatible' : null,
    mode,
    // Said plainly in the UI so nobody waits for a feature that is not there yet.
    note: mode === 'adapter' ? 'الموديل متوصل — التحسين بالذكاء الاصطناعي شغال.'
      : mode === 'proxy' ? 'التحسين بيمشي على سيرفر Pixexls — المفتاح على السوبابيز.'
      : mode === 'openai' ? 'التحسين بيمشي على الـendpoint اللي ظبطته.'
      : 'موديل الذكاء الاصطناعي مش متوصل. باني البرومبت بيشتغل بقواعد مكتوبة، بدون مفتاح وبدون إنترنت.'
  };
}

const ENHANCE_SYSTEM = 'أنت مساعد تصميم. خُد البرومبت اللي هيتبعت لموديل صور، وحسّنه: خليك محدد في الموضوع، الإضاءة، الكاميرا، '
  + 'الستايل، والنسبة، وضيف نيجاتيف لو ينفع. رجّع البرومبت المحسّن بس، بدون شرح وبدون مقدمات.';

// Ask a model to improve a prompt. The adapter wins when one is registered; otherwise the
// configured chat mode (our server or a direct endpoint) does the work. With nothing
// configured this returns ok:false so the caller keeps the rule-based result instead of
// pretending — and says which of the two happened.
export async function enhancePrompt(text, kind = 'image') {
  const source = String(text || '');
  if (adapter) {
    try {
      const improved = await adapter.enhance(source, kind);
      if (!improved || typeof improved !== 'string') return { ok: false, reason: 'emptyAnswer', text: source };
      return { ok: true, text: improved, provider: adapter.name || 'model' };
    } catch (err) {
      return { ok: false, reason: 'failed', message: String(err && err.message || err), text: source };
    }
  }
  // The user's own Worker first: free and keyless. The configured model (if any) stays as the
  // fallback for the day the Worker is down.
  const proxyText = await import('./proxy-text.js');
  const viaWorker = await proxyText.generateText({
    prompt: `${kind === 'image' ? 'برومبت صورة' : 'برومبت'}: ${source}`,
    system: ENHANCE_SYSTEM
  });
  if (viaWorker.ok) return { ok: true, text: viaWorker.text, provider: 'worker' };

  const settings = readSettings();
  const usable = settings.mode === 'proxy' || (settings.mode === 'openai' && !!settings.endpoint);
  if (!usable) {
    return { ok: false, reason: viaWorker.reason === 'network' ? 'network' : 'noModel', text: source, message: viaWorker.message || '' };
  }
  const r = await chatComplete([
    { role: 'system', content: ENHANCE_SYSTEM },
    { role: 'user', content: `${kind === 'image' ? 'برومبت صورة' : 'برومبت'}: ${source}` }
  ], { model: settings.model });
  if (!r.ok) return { ok: false, reason: r.reason || 'failed', text: source, message: r.message || '' };
  const improved = String(r.text || '').trim();
  if (!improved) return { ok: false, reason: 'emptyAnswer', text: source };
  return { ok: true, text: improved, provider: settings.mode };
}

// ---------- settings (this browser only — the site is public, so no key in the code) ----------
const SETTINGS_KEY = 'pixexls.ai.v1';

export const DEFAULTS = {
  mode: 'free',            // 'free' = keyless Pollinations · 'openai' = own endpoint · 'proxy' = our Edge Function
  endpoint: '',
  model: '',
  key: '',
  imageWidth: 1024,
  imageHeight: 1024
};

export function readSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return { ...DEFAULTS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch { return { ...DEFAULTS }; }
}

export function writeSettings(patch) {
  const next = { ...readSettings(), ...(patch || {}) };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function clearKey() {
  return writeSettings({ key: '' });
}

export function hasKey() {
  return !!readSettings().key;
}

// ---------- keyless image generation (Pollinations) ----------
// Measured limit: one image every 45 seconds per network, then HTTP 402 FREE_LIMIT.
export const FREE_COOLDOWN_MS = 45000;
let lastFreeCall = 0;

export function cooldownLeft() {
  return Math.max(0, FREE_COOLDOWN_MS - (Date.now() - lastFreeCall));
}

export function freeImageUrl(prompt, { width = 1024, height = 1024, seed = 0, negative = '' } = {}) {
  const q = encodeURIComponent(String(prompt || '').slice(0, 900));
  const neg = String(negative || '').trim();
  return `https://image.pollinations.ai/prompt/${q}?width=${Math.round(width)}&height=${Math.round(height)}&nologo=true&seed=${seed}`
    + (neg ? `&negative_prompt=${encodeURIComponent(neg.slice(0, 400))}` : '');
}

export async function generateImage(prompt, opts = {}) {
  const text = String(prompt || '').trim();
  if (!text) return { ok: false, reason: 'emptyPrompt' };
  // A prompt leaves the device, so it needs the permission the person set — checked here, at the
  // single place that talks to the provider, so no caller can skip it.
  const { can } = await import('./ai-permissions.js');
  if (!can('externalImage')) return { ok: false, reason: 'permissionDenied' };
  const settings = readSettings();
  // Pollinations answers at 768 on its longest side whatever is asked (measured 1 Jan 2027: a request
  // for 1024×1024 came back 768×768, and 768×1024 came back 665×886). The clamp below is applied only
  // on that fallback path, so the Worker's 1024×1024 is untouched.
  const MAX_FREE_SIDE = 768;
  const width = opts.width || settings.imageWidth;
  // The user's own Worker first: no key anywhere, 1024×1024, no logo, ~1.2s measured. Pollinations
  // stays underneath as the fallback for the day the free allowance runs out.
  if (opts.provider !== 'pollinations') {
    const proxy = await import('./proxy-image.js');
    const viaProxy = await proxy.generateViaProxy(text, { model: opts.model });
    if (viaProxy.ok) return viaProxy;
    if (viaProxy.reason === 'originNotAllowed' || viaProxy.reason === 'refused' || viaProxy.reason === 'emptyPrompt') return viaProxy;
    // quota · rateLimited · network · proxyError · timeout: fall through to Pollinations, but keep the
    // reason so the panel can say which one happened.
    opts.fallbackReason = viaProxy;
  }
  const height = opts.height || settings.imageHeight;
  const wait = cooldownLeft();
  if (wait > 0) return { ok: false, reason: 'rateLimited', retryAfterMs: wait };
  lastFreeCall = Date.now();
  const clampFree = (v) => Math.max(256, Math.min(MAX_FREE_SIDE, Math.round(Number(v) || MAX_FREE_SIDE)));
  const freeWidth = clampFree(width);
  const freeHeight = clampFree(height);
  const url = freeImageUrl(text, { width: freeWidth, height: freeHeight, seed: opts.seed || 0, negative: opts.negative || '' });
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) {
      let message = '';
      try { const body = await res.json(); message = body?.error?.message || body?.error || ''; } catch { /* not json */ }
      return { ok: false, reason: res.status === 402 ? 'rateLimited' : 'httpError', status: res.status, message, retryAfterMs: res.status === 402 ? FREE_COOLDOWN_MS : 0 };
    }
    const blob = await res.blob();
    if (!/^image\//.test(blob.type || '')) return { ok: false, reason: 'notAnImage', status: res.status };
    const dataUrl = await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => resolve('');
      fr.readAsDataURL(blob);
    });
    if (!dataUrl.startsWith('data:image/')) return { ok: false, reason: 'notAnImage' };
    return { ok: true, dataUrl, bytes: blob.size, width: freeWidth, height: freeHeight, url, provider: 'pollinations', fallbackReason: opts.fallbackReason || null };
  } catch (err) {
    return { ok: false, reason: 'network', message: String(err && err.message || err) };
  }
}

// ---------- proxy mode: the model key lives on the server, not in this browser ----------
export function proxyUrl() {
  const c = pushConfig();
  const base = String(c.url || '').replace(/\/+$/, '');
  return { url: base ? `${base}/functions/v1/pixexls-ai` : '', anonKey: String(c.anonKey || '') };
}

// Ask the function what it can do. It answers with whether a key is configured and which
// model — never the key itself, so this is safe to show in the panel.
export async function serverStatus() {
  const { url, anonKey } = proxyUrl();
  if (!url || !anonKey) return { ok: false, reason: 'notConfigured' };
  try {
    const res = await fetch(url, { headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` } });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return { ok: false, reason: 'httpError', status: res.status };
    return {
      ok: true,
      configured: !!data.configured,
      provider: String(data.provider || ''),
      model: String(data.model || ''),
      limitPerHour: Number(data.limitPerHour || 0)
    };
  } catch (err) {
    return { ok: false, reason: 'network', message: String(err && err.message || err) };
  }
}

async function proxyChat(messages, opts) {
  const { url, anonKey } = proxyUrl();
  if (!url || !anonKey) return { ok: false, reason: 'notConfigured' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey, authorization: `Bearer ${anonKey}` },
      body: JSON.stringify({ device_token: deviceToken(), messages, model: opts.model || readSettings().model || '' })
    });
    const data = await res.json().catch(() => null);
    if (res.status === 503) return { ok: false, reason: 'serverNotConfigured' };
    if (res.status === 429) return { ok: false, reason: 'quota' };
    if (!res.ok || !data || data.ok !== true) return { ok: false, reason: 'httpError', status: res.status, message: String(data?.message || data?.error || '') };
    if (typeof data.text !== 'string') return { ok: false, reason: 'badAnswer' };
    return { ok: true, text: data.text, model: data.model || '' };
  } catch (err) {
    return { ok: false, reason: 'network', message: String(err && err.message || err) };
  }
}

// ---------- optional: any OpenAI-compatible endpoint (opencode, Gemini proxy, local) ----------
export async function chatComplete(messages, opts = {}) {
  const settings = readSettings();
  if (settings.mode === 'proxy') return proxyChat(messages, opts);
  if (settings.mode !== 'openai' || !settings.endpoint) {
    // No endpoint and no key configured: the user's own Worker answers, free, and the local path
    // stays as the fallback for when it is unreachable.
    const proxyText = await import('./proxy-text.js');
    const { prompt, system } = proxyText.messagesToPrompt(messages);
    const viaWorker = await proxyText.generateText({ prompt, system, maxTokens: opts.maxTokens || 400, model: opts.model });
    if (viaWorker.ok) return { ok: true, text: viaWorker.text, model: viaWorker.model, provider: 'worker' };
    return { ok: false, reason: viaWorker.reason === 'rateLimited' ? 'quota' : 'notConfigured', message: viaWorker.message || '' };
  }
  const base = String(settings.endpoint).replace(/\/+$/, '');
  const url = /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(settings.key ? { Authorization: `Bearer ${settings.key}` } : {})
      },
      body: JSON.stringify({ model: opts.model || settings.model || 'default', messages, temperature: 0.7 })
    });
    if (!res.ok) return { ok: false, reason: 'httpError', status: res.status };
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') return { ok: false, reason: 'badAnswer' };
    return { ok: true, text };
  } catch (err) {
    return { ok: false, reason: 'network', message: String(err && err.message || err) };
  }
}
