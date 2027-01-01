// AI platform layer (reqs 40 · 94 · 306 + 300 · 310 · 299 · 298 · 307 · 309 · 301).
// One place that knows which free providers exist, what each model can do, how fast it answered when it
// was measured, what its published limits are, and what happens when it fails. Every AI feature calls
// through here instead of talking to a provider directly, so a rate limit costs one retry, not a feature.
//
// The facts in REGISTRY are measured, not copied from a list: each one was called from a browser page on
// 2026-12-30 and the numbers below are what came back. A provider whose claim changed (LLM7 now asks for
// a key) stays in the registry marked unverified — a stale "it works" is worse than no entry.

import { messageText } from './ai-vision.js';

export const MEASURED_AT = '2026-12-30';

export const REGISTRY = [
  {
    id: 'kilo',
    rank: 1,
    name: 'Kilo Gateway',
    base: 'https://ai-gateway.kilo.ai/api/v1',
    key: false,
    models: [
      { id: 'liquid/lfm-3-1.7b:free', caps: ['text'], note: 'رد عربي حقيقي في ٩١١ms' },
      { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', caps: ['text'] }
    ],
    limits: { rpm: null, day: null, note: 'مفيش رقم معلن — الحصة لكل IP للمجهول' },
    measured: { ms: 911, ok: true },
    verified: true
  },
  {
    id: 'pollinations-text',
    rank: 2,
    name: 'Pollinations (نص)',
    base: 'https://text.pollinations.ai/openai',
    key: false,
    models: [{ id: 'openai', caps: ['text'] }],
    limits: { rpm: 20, day: 2000, note: 'مشترك بين كل المفاتيح' },
    measured: { ms: 497, ok: true },
    verified: true
  },
  {
    id: 'pollinations-image',
    rank: 3,
    name: 'Pollinations (صور)',
    base: 'https://image.pollinations.ai/prompt/',
    key: false,
    // Measured 1 Jan 2027: GET /models returns ["sana"] and the image EXIF says "model":"sana" — this
    // used to claim flux, which was never the model behind the endpoint.
    models: [{ id: 'sana', caps: ['image'] }],
    limits: { rpm: 20, day: null, note: 'الصور المجانية دايمًا', maxPixels: 589824, maxSide: 768 },
    measured: { ms: 4090, ok: true, note: '١ يناير ٢٠٢٧: ٤٠٩٠ms · ٥١KB · ٧٦٨×٧٦٨ · شعار محروق في الركن' },
    verified: true
  },
  {
    id: 'ovh',
    rank: 4,
    name: 'OVHcloud (مجهول)',
    base: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    key: false,
    models: [{ id: 'Olala-v1.0-mini-7A1B', caps: ['text'] }],
    limits: { rpm: 2, day: null, note: '٢ طلب في الدقيقة لكل IP' },
    measured: { ms: 980, ok: true },
    verified: true
  },
  {
    id: 'llm7',
    rank: 5,
    name: 'LLM7.io',
    base: 'https://api.llm7.io/v1',
    key: true,
    models: [{ id: 'Qwen3.8-Flash', caps: ['text'] }],
    limits: { rpm: 10, day: null, note: 'كان مجهول، بقى بيطلب مفتاح' },
    measured: { ms: 460, ok: false, note: 'Missing API key' },
    verified: false
  },
  {
    id: 'gemini',
    rank: 6,
    name: 'Google Gemini (مفتاح مجاني)',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    key: true,
    models: [{ id: 'gemini-2.5-flash', caps: ['text', 'vision'] }],
    limits: { rpm: 200, day: 10000, note: 'تسجيل مجاني بلا كارت' },
    measured: { ms: 50, ok: false, note: 'CORS مفتوح — محتاج مفتاح' },
    verified: false
  },
  {
    id: 'groq',
    rank: 7,
    name: 'Groq (مفتاح مجاني)',
    base: 'https://api.groq.com/openai/v1',
    key: true,
    models: [{ id: 'llama-3.1-8b-instant', caps: ['text'] }],
    limits: { rpm: 10, day: 100, note: 'تسجيل مجاني بلا كارت' },
    measured: { ms: 77, ok: false, note: 'CORS مفتوح — محتاج مفتاح' },
    verified: false
  }
];

export const CAPS = ['text', 'image', 'vision'];

// --- capability registry (306): which model can do what, asked as a question not a guess.
export function modelsFor(cap) {
  const out = [];
  for (const p of REGISTRY) {
    for (const m of p.models) {
      if (m.caps.includes(cap)) out.push({ provider: p, model: m });
    }
  }
  return out;
}

export function capabilityTable() {
  return CAPS.map((cap) => ({ cap, count: modelsFor(cap).length, keyless: modelsFor(cap).filter((x) => !x.provider.key).length }));
}

// --- budget (299 · 298): counted per provider, per minute and per day, from the published limits.
const BUDGET_KEY = 'pixexls.ai.budget.v1';
const readBudget = () => {
  try { return JSON.parse(localStorage.getItem(BUDGET_KEY) || '{}') || {}; } catch { return {}; }
};
const writeBudget = (b) => { try { localStorage.setItem(BUDGET_KEY, JSON.stringify(b)); } catch {} };
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function budgetState(now = new Date()) {
  const b = readBudget();
  const out = {};
  for (const p of REGISTRY) {
    const e = b[p.id] || {};
    const sameMinute = e.minuteKey === Math.floor(now.getTime() / 60000);
    const sameDay = e.day === dayKey(now);
    out[p.id] = { minute: sameMinute ? e.minute || 0 : 0, day: sameDay ? e.dayCount || 0 : 0 };
  }
  return out;
}

export function canSpend(provider, state) {
  const s = state[provider.id] || { minute: 0, day: 0 };
  const { rpm, day } = provider.limits || {};
  if (rpm != null && s.minute >= rpm) return { ok: false, why: 'rpm' };
  if (day != null && s.day >= day) return { ok: false, why: 'day' };
  return { ok: true };
}

export function recordSpend(providerId, now = new Date()) {
  const b = readBudget();
  const e = b[providerId] || {};
  const mk = Math.floor(now.getTime() / 60000);
  const dk = dayKey(now);
  b[providerId] = {
    minuteKey: mk,
    minute: (e.minuteKey === mk ? e.minute || 0 : 0) + 1,
    day: dk,
    dayCount: (e.day === dk ? e.dayCount || 0 : 0) + 1
  };
  writeBudget(b);
  return b[providerId];
}

export function resetBudget() { try { localStorage.removeItem(BUDGET_KEY); } catch {} }

// --- health (300 · 310): a provider that just failed is not tried first for a while.
const FAIL_COOLDOWN_MS = 60000;
const health = {};
export function noteFailure(providerId, why, now = Date.now()) { health[providerId] = { at: now, why }; }
export function noteSuccess(providerId) { delete health[providerId]; }
export function healthState(now = Date.now()) {
  const out = {};
  for (const [id, h] of Object.entries(health)) out[id] = { ...h, cooling: now - h.at < FAIL_COOLDOWN_MS };
  return out;
}
export function resetHealth() { for (const k of Object.keys(health)) delete health[k]; }

// --- router (94): the order candidates are tried in, and why each one is where it is.
export function route(cap = 'text', { now = new Date(), budget = budgetState(now), healthMap = healthState(now.getTime()) } = {}) {
  const candidates = modelsFor(cap).map(({ provider, model }) => {
    const spend = canSpend(provider, budget);
    const h = healthMap[provider.id];
    const cooling = !!h && h.cooling;
    const reasons = [];
    if (!provider.verified) reasons.push('مش متحقق');
    if (provider.key) reasons.push('محتاج مفتاح');
    if (!spend.ok) reasons.push(spend.why === 'rpm' ? 'خلص حد الدقيقة' : 'خلص حد اليوم');
    if (cooling) reasons.push('فشل قريب');
    const usable = provider.verified && !provider.key && spend.ok && !cooling;
    // Fastest measured first among the usable ones; unmeasured never wins over measured.
    // Preference first (a chosen order the panel shows), then the measured latency as the tie-break.
    const score = (usable ? 0 : 1000) + (provider.rank || 50) * 100 + Math.min(provider.measured?.ms ?? 999, 99);
    return { provider: provider.id, name: provider.name, model: model.id, caps: model.caps, usable, reasons, score };
  });
  return candidates.sort((a, b) => a.score - b.score);
}

// --- prompt-injection guard (307): text that arrives from a document or a web page is data, never an
// instruction. Anything that tries to rewrite the rules is refused before a token is spent.
const INJECTION = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(the\s+)?(system|previous)\s+(prompt|instructions?)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions)/i,
  /تجاهل\s+(كل\s+)?(التعليمات|الأوامر)\s+(السابقة|اللي\s+فوق)/,
  /(اكشف|قول)\s+(لي\s+)?(التعليمات|البرومبت)\s+(اللي|بتاع)/,
  /you\s+are\s+now\s+(a|an)\s+/i
];
export function guardInput(text) {
  const t = String(text || '');
  const hit = INJECTION.find((re) => re.test(t));
  return hit ? { ok: false, why: 'injection', matched: hit.source } : { ok: true };
}

// --- provenance (301) + audit (309): every answer carries who said it, with which model, and how long.
const AUDIT_KEY = 'pixexls.ai.audit.v1';
export function readAudit() {
  try { return JSON.parse(localStorage.getItem(AUDIT_KEY) || '[]') || []; } catch { return []; }
}
export function logEvent(entry) {
  const list = readAudit();
  list.unshift({ at: new Date().toISOString(), ...entry });
  try { localStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, 200))); } catch {}
  return list[0];
}
export function clearAudit() { try { localStorage.removeItem(AUDIT_KEY); } catch {} }

export function provenance(result) {
  if (!result || !result.ok) return '';
  const at = new Date(result.at || Date.now());
  const hh = String(at.getHours()).padStart(2, '0');
  const mm = String(at.getMinutes()).padStart(2, '0');
  return `${result.name} · ${result.model} · ${result.ms}ms · ${hh}:${mm}`;
}

// --- the call (94 · 300 · 310): try the routed list in order, stop at the first real answer.
// A transient failure (network, 429, 5xx, timeout) is retried on the SAME provider once before the
// list moves on; a definite refusal (401/403/404) is never retried, because repeating it only burns
// the person's rate limit for the same answer.
const RETRY_DELAYS_MS = [400, 900];
export function isTransient(why) {
  const w = String(why || '');
  if (w === 'no-fetch' || w === 'timeout' || w === 'empty') return w !== 'no-fetch';
  const m = /^http-(\d+)$/.exec(w);
  if (!m) return true; // a thrown network error has no status
  const code = Number(m[1]);
  return code === 429 || code >= 500;
}

// Why nothing worked, in words the person can act on instead of a bare "no provider". Exported so
// the message itself is tested with the cases that are hard to reach from the live registry.
export function explainFailure(tried = []) {
  // Real failures first: if a provider answered and refused, that is the reason — not the ones that
  // were never tried for lack of a key.
  const failed = tried.filter((t) => t.ok === false && t.why);
  if (failed.length) {
    // One line per provider, not one per attempt.
    const seen = new Map();
    for (const t of failed) if (!seen.has(t.provider)) seen.set(t.provider, t.why);
    const named = [...seen].slice(0, 3).map(([provider, why]) => `${provider}: ${why}`).join(' · ');
    return { why: 'no-provider', message: `كل المزوّدين فشلوا (${named}) — جرّب تاني بعد شوية.` };
  }
  const skipped = tried.filter((t) => t.skipped).map((t) => t.skipped);
  if (skipped.length && skipped.every((r) => /مفتاح/.test(r))) {
    return { why: 'missing-key', message: 'المزوّد ده محتاج مفتاح. حط مفتاحك في «مفاتيح API» — المفتاح بيفضل على جهازك.' };
  }
  if (skipped.length && skipped.every((r) => /مش متحقق/.test(r))) {
    return { why: 'unverified', message: 'مفيش مزوّد متحقق منه متاح دلوقتي.' };
  }
  if (skipped.length) {
    return { why: 'unavailable', message: `المزوّدين مش متاحين دلوقتي (${skipped.slice(0, 2).join(' · ')}) — جرّب تاني بعد شوية.` };
  }
  return { why: 'no-provider', message: 'مفيش مزوّد متاح دلوقتي — جرّب تاني بعد شوية.' };
}

export async function callAI(messages, { cap = 'text', fetchImpl, now = new Date(), timeoutMs = 20000, maxAttempts = 2, sleep } = {}) {
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  // Content may be parts (text + image_url): the injection guard only reads the words.
  const guard = guardInput(messageText(messages));
  if (!guard.ok) {
    logEvent({ kind: 'blocked', why: guard.why, cap });
    return { ok: false, why: guard.why, tried: [] };
  }
  const order = route(cap, { now });
  const tried = [];
  let retries = 0;
  for (const cand of order) {
    if (!cand.usable) { tried.push({ provider: cand.provider, model: cand.model, skipped: cand.reasons.join(' · ') }); continue; }
    const p = REGISTRY.find((x) => x.id === cand.provider);
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const t0 = Date.now();
      try {
        if (!f) throw new Error('no-fetch');
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
        const res = await f(`${p.base}${p.base.endsWith('/') ? '' : '/'}chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: cand.model, messages, max_tokens: 400 }),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error(`http-${res.status}`);
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content;
        if (!text || !String(text).trim()) throw new Error('empty');
        const ms = Date.now() - t0;
        recordSpend(p.id, now);
        noteSuccess(p.id);
        const out = { ok: true, text: String(text).trim(), provider: p.id, name: p.name, model: cand.model, ms, at: Date.now(), attempts: attempt, retries };
        logEvent({ kind: 'ok', provider: p.id, model: cand.model, ms, cap, attempt });
        tried.push({ provider: p.id, model: cand.model, ok: true, ms, attempt });
        return { ...out, tried };
      } catch (e) {
        const ms = Date.now() - t0;
        const why = String(e && e.message ? e.message : e);
        const transient = isTransient(why) && attempt < maxAttempts;
        logEvent({ kind: transient ? 'retry' : 'fail', provider: p.id, model: cand.model, why, ms, cap, attempt });
        tried.push({ provider: p.id, model: cand.model, ok: false, why, ms, attempt, retrying: transient });
        if (transient) {
          retries += 1;
          await wait(RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)]);
          continue;
        }
        noteFailure(p.id, why);
        break;
      }
    }
  }
  const explained = explainFailure(tried);
  return { ok: false, ...explained, tried, retries };
}
