// Text providers — one registry, one default, one backup. The key never lives here: every call goes
// to the Supabase Edge Function, which holds the secret and answers honestly when it has none.
import { readConfig } from './push-engine.js';

const LOG_KEY = 'pixexls_ai_log';
const PREF_KEY = 'pixexls_ai_pref';

// Capabilities are declared per provider and are what the UI is allowed to promise.
const ALL_CAPS = ['write', 'rewrite', 'proofread', 'summarize', 'titles', 'describe', 'adCopy', 'analyse', 'typography', 'arabic'];

export const PROVIDERS = [
  {
    id: 'gemini',
    name: 'Gemini',
    vendor: 'Google',
    role: 'default',
    models: ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash'],
    defaultModel: 'gemini-2.0-flash',
    capabilities: ALL_CAPS,
    note: 'المزوّد الأساسي المختار'
  },
  {
    id: 'groq',
    name: 'Groq',
    vendor: 'Groq',
    role: 'backup',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    defaultModel: 'llama-3.3-70b-versatile',
    capabilities: ALL_CAPS.filter((c) => c !== 'describe'),
    note: 'الاحتياطي لما الأساسي يتعطل'
  },
  {
    id: 'nvidia',
    name: 'NVIDIA Nemotron',
    vendor: 'NVIDIA NIM',
    role: 'available',
    models: ['nvidia/nemotron-3-ultra-550b-a55b'],
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b',
    capabilities: ALL_CAPS,
    note: 'مجاني على NVIDIA NIM — مسجّل ومش مختار'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    vendor: 'OpenAI',
    role: 'available',
    models: ['gpt-4o-mini'],
    defaultModel: 'gpt-4o-mini',
    capabilities: ALL_CAPS,
    note: 'مسجّل ومش مختار'
  }
];

export function providerById(id) {
  return PROVIDERS.find((p) => p.id === id) || null;
}

export function readPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    const def = providerById(raw.defaultProvider) ? raw.defaultProvider : 'gemini';
    const backup = providerById(raw.backupProvider) && raw.backupProvider !== def ? raw.backupProvider : 'groq';
    const models = raw.models && typeof raw.models === 'object' ? raw.models : {};
    return { defaultProvider: def, backupProvider: backup, models };
  } catch (err) {
    return { defaultProvider: 'gemini', backupProvider: 'groq', models: {} };
  }
}

export function writePrefs(patch = {}) {
  const next = { ...readPrefs(), ...patch };
  try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch (err) { /* private mode */ }
  return next;
}

export function modelFor(providerId, prefs = readPrefs()) {
  const p = providerById(providerId);
  if (!p) return '';
  const chosen = prefs.models && prefs.models[providerId];
  return p.models.includes(chosen) ? chosen : p.defaultModel;
}

// ---- usage log -------------------------------------------------------------------------------
export function readLog() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(-50) : [];
  } catch (err) { return []; }
}

export function logCall(entry) {
  const log = readLog();
  log.push({ at: new Date().toISOString(), ...entry });
  try { localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-50))); } catch (err) { /* full */ }
  return log;
}

export function clearLog() {
  try { localStorage.removeItem(LOG_KEY); } catch (err) { /* nothing to clear */ }
}

// ---- talking to the Edge Function ------------------------------------------------------------
const endpoint = () => {
  const cfg = readConfig();
  if (!cfg.url) return null;
  return `${String(cfg.url).replace(/\/$/, '')}/functions/v1/pixexls-ai`;
};

async function callFunction(body, { timeoutMs = 12000 } = {}) {
  const url = endpoint();
  if (!url) return { ok: false, reason: 'notConfigured' };
  const cfg = readConfig();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: cfg.anonKey || '', authorization: `Bearer ${cfg.anonKey || ''}` },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    if (!res.ok) {
      // The proxy only answers registered devices: say that plainly instead of "http400".
      const code = (() => { try { return JSON.parse(text).error || ''; } catch { return ''; } })();
      if (code === 'no-device') return { ok: false, reason: 'deviceNotRegistered', detail: text.slice(0, 160) };
      return { ok: false, reason: `http${res.status}`, detail: text.slice(0, 160) };
    }
    return { ok: true, data };
  } catch (err) {
    return { ok: false, reason: err && err.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

// The cheapest honest probe: the function answers a GET with its configuration state.
async function probeConfigured(providerId = '') {
  const url = endpoint();
  if (!url) return { ok: false, reason: 'notConfigured' };
  const cfg = readConfig();
  try {
    const r = await fetch(`${url}?probe=1${providerId ? `&provider=${encodeURIComponent(providerId)}` : ''}`, {
      headers: { apikey: cfg.anonKey || '', authorization: `Bearer ${cfg.anonKey || ''}` }
    });
    const text = await r.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) { data = null; }
    return r.ok && data ? { ok: true, data } : { ok: false, reason: `http${r.status}`, detail: text.slice(0, 160) };
  } catch (err) {
    return { ok: false, reason: 'network' };
  }
}

// Test Connection: a probe that never pretends. Three honest outcomes.
export async function testConnection(providerId, { timeoutMs = 12000 } = {}) {
  const p = providerById(providerId);
  if (!p) return { ok: false, state: 'unknownProvider', note: 'مزوّد غير مسجّل' };
  const started = Date.now();
  const res = await probeConfigured(p.id);
  const ms = Date.now() - started;
  let out;
  if (!res.ok) {
    out = { ok: false, state: res.reason === 'notConfigured' ? 'notConfigured' : 'error', reason: res.reason, detail: res.detail || '', ms };
  } else if (res.data && res.data.configured === false) {
    out = { ok: false, state: 'waitingKey', reason: 'noKey', ms, note: 'الدالة شغالة ومفيش مفتاح محفوظ لسه' };
  } else if (res.data && (res.data.ok === true || res.data.configured === true)) {
    // The proxy is one endpoint with one key: report what it really is (its own provider host and
    // model), not the label the user picked. Otherwise "Gemini" would look like it runs Gemini.
    out = { ok: true, state: 'ready', ms, model: res.data.model || modelFor(p.id), via: res.data.provider || '', sharedProxy: !!res.data.provider && !String(res.data.provider).includes(p.id) };
  } else {
    out = { ok: false, state: 'error', reason: 'unexpected', ms, detail: JSON.stringify(res.data).slice(0, 120) };
  }
  logCall({ kind: 'test', provider: p.id, state: out.state, ms, error: out.reason || '' });
  return out;
}

// A text task: primary first, backup only when the primary actually failed (never on a missing key).
export async function generateText(task, payload = {}, { timeoutMs = 20000 } = {}) {
  // The text (or a description of the layers) would leave the device: that is a permission, not a
  // preference, and it is checked before any provider is called.
  const { can } = await import('./ai-permissions.js');
  if (!can('externalText')) return { ok: false, reason: 'permissionDenied', attempts: [] };
  const prefs = readPrefs();
  // If the function says it holds no key, a POST can only fail — say so instead of faking a call.
  const probe = await probeConfigured(prefs.defaultProvider);
  if (probe.ok && probe.data && probe.data.configured === false) {
    logCall({ kind: 'generate', provider: prefs.defaultProvider, task, ok: false, error: 'waitingKey' });
    return { ok: false, reason: 'waitingKey', attempts: [{ provider: prefs.defaultProvider, state: 'waitingKey' }] };
  }
  const order = [prefs.defaultProvider, prefs.backupProvider].filter(Boolean);
  const attempts = [];
  for (const id of order) {
    const p = providerById(id);
    if (!p) continue;
    if (!p.capabilities.includes(task)) { attempts.push({ provider: id, state: 'unsupportedTask' }); continue; }
    const started = Date.now();
    const res = await callFunction({ task, provider: id, model: modelFor(id, prefs), payload }, { timeoutMs });
    const ms = Date.now() - started;
    if (res.ok && res.data && typeof res.data.text === 'string') {
      logCall({ kind: 'generate', provider: id, task, ok: true, ms });
      return { ok: true, provider: id, text: res.data.text, ms, attempts };
    }
    const state = !res.ok ? res.reason : (res.data && res.data.configured === false ? 'waitingKey' : 'error');
    attempts.push({ provider: id, state, ms });
    logCall({ kind: 'generate', provider: id, task, ok: false, ms, error: state });
  }
  return { ok: false, attempts, reason: attempts.some((a) => a.state === 'waitingKey') ? 'waitingKey' : (attempts[0] ? attempts[0].state : 'noProvider') };
}
