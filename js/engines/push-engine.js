// Real Web Push + background sync for Pixexls, on the Supabase project that already
// exists for Canvix. Nothing secret lives here: the VAPID *public* key is public by
// design, the anon key is the client key, and every write goes through a security-definer
// RPC that checks the device token. The private VAPID key and the trigger key stay in
// Supabase Secrets and are only used by the Edge Function.
const CONFIG_KEY = 'pixexls.push.v1';
const TOKEN_KEY = 'pixexls.push.token.v1';

export const PUSH_DEFAULTS = {
  // Filled in from the project's own settings once; a user can point this at another
  // project in the panel, and nothing breaks if it is empty (push simply reports off).
  url: 'https://teomcmttjgnibngkgpin.supabase.co',
  anonKey: 'sb_publishable_LxXOxgkqiw_zRK3tNRdKXw_jPVmyrBs',
  vapidPublicKey: 'BGJBNiKdspAe5AZ0F5f_mQxujz39UBIcp3mTwHoDzoZaM9HJ8-PQR0QPxn_ZRT_74NAPOemsLtjxD5N834m3bPs'
};

export function readConfig() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CONFIG_KEY) || 'null');
    return { ...PUSH_DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch (err) { return { ...PUSH_DEFAULTS }; }
}

export function writeConfig(patch = {}) {
  const next = { ...readConfig(), ...patch };
  try { window.localStorage.setItem(CONFIG_KEY, JSON.stringify(next)); return true; } catch (err) { return false; }
}

export function deviceToken() {
  try {
    let t = window.localStorage.getItem(TOKEN_KEY);
    if (t && /^[a-f0-9]{32,64}$/.test(t)) return t;
    const bytes = new Uint8Array(24);
    (window.crypto || {}).getRandomValues?.(bytes);
    t = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(TOKEN_KEY, t);
    return t;
  } catch (err) { return ''; }
}

export function support() {
  const sw = 'serviceWorker' in navigator;
  const push = 'PushManager' in window;
  const notif = 'Notification' in window;
  const sync = sw && 'SyncManager' in window;
  return { serviceWorker: sw, push, notifications: notif, backgroundSync: sync, periodicSync: sw && 'periodicSync' in (window.ServiceWorkerRegistration?.prototype || {}) };
}

export function permission() {
  if (!('Notification' in window)) return 'unsupported';
  try { return Notification.permission; } catch (err) { return 'unsupported'; }
}

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function bytesToB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    await navigator.serviceWorker.register('sw.js');
    return await navigator.serviceWorker.ready;
  } catch (err) { return null; }
}

function rpcUrl(config, fn) {
  return `${String(config.url).replace(/\/$/, '')}/rest/v1/rpc/${fn}`;
}

async function rpc(config, fn, body) {
  if (!config.url || !config.anonKey) return { ok: false, reason: 'notConfigured' };
  try {
    const res = await fetch(rpcUrl(config, fn), {
      referrerPolicy: 'no-referrer',
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: config.anonKey, authorization: `Bearer ${config.anonKey}` },
      body: JSON.stringify(body)
    });
    if (!res.ok) return { ok: false, reason: `http${res.status}` };
    const data = await res.json().catch(() => null);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, reason: 'network' };
  }
}

// The browser keeps Notification.requestPermission() pending for as long as its prompt is
// on screen, and in a few shells (in-app webviews, some kiosk modes) it never settles at all.
// Without a ceiling the button would say "asking for permission…" for ever, so wait a bounded
// time and then say plainly that the answer never came.
const PERMISSION_WAIT_MS = 90_000;

function waitOrGiveUp(promise, ms) {
  return Promise.race([
    Promise.resolve(promise).then((v) => ({ settled: true, value: v }), () => ({ settled: true })),
    new Promise((res) => setTimeout(() => res({ settled: false }), ms))
  ]);
}

// Ask the OS for permission, subscribe the service worker, and register this device.
export async function enablePush({ requestPermission = true, permissionTimeoutMs = PERMISSION_WAIT_MS } = {}) {
  const sup = support();
  if (!sup.serviceWorker || !sup.push) return { ok: false, reason: 'unsupported' };
  const config = readConfig();
  if (!config.vapidPublicKey || !config.anonKey) return { ok: false, reason: 'notConfigured' };
  let timedOut = false;
  if (requestPermission && permission() === 'default') {
    try {
      const r = await waitOrGiveUp(Notification.requestPermission(), permissionTimeoutMs);
      timedOut = !r.settled;
    } catch (err) { /* the state below says what happened */ }
  }
  if (timedOut && permission() !== 'granted') return { ok: false, reason: 'permissionTimeout' };
  if (permission() !== 'granted') return { ok: false, reason: permission() === 'denied' ? 'denied' : 'notGranted' };
  const reg = await registration();
  if (!reg) return { ok: false, reason: 'noWorker' };
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToBytes(config.vapidPublicKey)
      });
    } catch (err) {
      return { ok: false, reason: 'subscribeFailed' };
    }
  }
  const json = sub.toJSON();
  const token = deviceToken();
  const saved = await rpc(config, 'pixexls_subscribe', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh || '',
    p_auth: json.keys?.auth || '',
    p_token: token,
    p_ua: String(navigator.userAgent || '').slice(0, 180)
  });
  if (!saved.ok) { writePushError(saved.reason || 'saveFailed'); return { ok: false, reason: saved.reason, subscription: json.endpoint }; }
  writePushError('');
  return { ok: true, endpoint: json.endpoint, token };
}

export async function disablePush() {
  const reg = await registration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const config = readConfig();
  if (sub) {
    const json = sub.toJSON();
    await rpc(config, 'pixexls_unsubscribe', { p_endpoint: json.endpoint, p_token: deviceToken() });
    try { await sub.unsubscribe(); } catch (err) { /* it is going away either way */ }
  }
  return { ok: true };
}

export async function currentSubscription() {
  const reg = await registration();
  if (!reg) return null;
  const sub = await reg.pushManager.getSubscription().catch(() => null);
  return sub ? sub.toJSON() : null;
}

// Queue a notification. The Edge Function (on a one-minute schedule) delivers it, so it
// arrives even when the app is closed — that is the part local notifications could not do.
export async function enqueueNotification({ title, body = '', tag = '', url = '' }) {
  const config = readConfig();
  const r = await rpc(config, 'pixexls_enqueue', {
    p_token: deviceToken(),
    p_title: String(title || '').slice(0, 120),
    p_body: String(body || '').slice(0, 300),
    p_tag: String(tag || '').slice(0, 40),
    p_url: String(url || '').slice(0, 300)
  });
  return r;
}

// Background sync: saves that could not reach storage wait here and go out when the
// browser gives the app a sync event (or, on browsers without it, when we are online).
const QUEUE_KEY = 'pixexls.saveQueue.v1';

export function readQueue() {
  try {
    const list = JSON.parse(window.localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (err) { return []; }
}

export function queueSave(entry) {
  const list = readQueue();
  list.push({ ...entry, at: new Date().toISOString() });
  try { window.localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-20))); return true; } catch (err) { return false; }
}

export function clearQueue() {
  try { window.localStorage.removeItem(QUEUE_KEY); return true; } catch (err) { return false; }
}

export async function requestBackgroundSync(tag = 'pixexls-sync') {
  const reg = await registration();
  if (!reg || !('sync' in reg)) return { ok: false, reason: 'unsupported' };
  try {
    await reg.sync.register(tag);
    return { ok: true };
  } catch (err) { return { ok: false, reason: 'registerFailed' }; }
}

// One of the six states the spec names, derived from what the browser actually says. Pure, so the
// panel and the tests read the same mapping.
export function describePushState({ supported = true, permission: perm = 'default', subscribed = false, lastError = '' } = {}) {
  if (!supported) return { state: 'unsupported', ar: 'المتصفح مش مدعّم', en: 'Unsupported browser' };
  if (perm === 'denied') return { state: 'denied', ar: 'الإذن مرفوض', en: 'Permission denied' };
  if (lastError) return { state: 'connectionError', ar: 'مشكلة اتصال بالسيرفر', en: 'Connection error', detail: lastError };
  if (perm !== 'granted') return { state: 'notEnabled', ar: 'الإشعارات مقفولة', en: 'Not enabled' };
  if (!subscribed) return { state: 'waitingDevice', ar: 'الإذن متاح — مستني الجهاز يشترك', en: 'Permission granted — waiting for the device to subscribe' };
  return { state: 'subscribed', ar: 'مشترك ومفعّل', en: 'Subscribed' };
}

const LAST_ERROR_KEY = 'pixexls_push_last_error';
export function readPushError() {
  try { return localStorage.getItem(LAST_ERROR_KEY) || ''; } catch (err) { return ''; }
}
export function writePushError(text) {
  try { if (text) localStorage.setItem(LAST_ERROR_KEY, String(text).slice(0, 120)); else localStorage.removeItem(LAST_ERROR_KEY); } catch (err) { /* private mode */ }
}

// The live status: what the browser says right now, plus the last server error we recorded.
export async function pushStatus() {
  const sup = support();
  const supported = sup.serviceWorker && sup.push && sup.notifications;
  const perm = permission();
  let subscribed = false;
  if (supported && perm === 'granted') {
    const sub = await currentSubscription();
    subscribed = !!sub;
  }
  const described = describePushState({ supported, permission: perm, subscribed, lastError: readPushError() });
  return { ...described, supported, permission: perm, subscribed, configured: pushState().configured };
}

// A subscription can go stale: the browser expires it, or the push service drops the endpoint.
// Renewal is silent (no permission prompt) and only reports what it did.
export async function ensureFreshSubscription() {
  if (permission() !== 'granted') return { renewed: false, reason: 'noPermission' };
  const reg = await registration();
  if (!reg) return { renewed: false, reason: 'noWorker' };
  const sub = await reg.pushManager.getSubscription().catch(() => null);
  const expired = sub && sub.expirationTime && sub.expirationTime > 0 && sub.expirationTime <= Date.now();
  if (sub && !expired) return { renewed: false, reason: 'fresh' };
  if (expired) { try { await sub.unsubscribe(); } catch (err) { /* it is dead anyway */ } }
  const out = await enablePush({ requestPermission: false });
  writePushError(out.ok ? '' : (out.reason || 'renewFailed'));
  return { renewed: !!out.ok, reason: out.ok ? 'renewed' : (out.reason || 'renewFailed') };
}

export function pushState() {
  const sup = support();
  const config = readConfig();
  return {
    ...sup,
    permission: permission(),
    configured: !!(config.url && config.anonKey && config.vapidPublicKey),
    url: config.url,
    queued: readQueue().length,
    token: deviceToken().slice(0, 6) + '…'
  };
}

export { bytesToB64, b64ToBytes };
