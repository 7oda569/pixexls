// Text from the user's own Worker: free, no key anywhere, and the same allowance as the images
// (10,000 neurons/day — a short sentence costs a fraction of an image).
//
// Measured 1 Jan 2027 with curl against the live Worker:
//   POST /text {prompt, max_tokens} -> 847ms, llama-3.3-70b-instruct-fp8-fast, answer in
//   result.choices[0].message.content.
//   POST /text {prompt, system, max_tokens} -> 323ms for a short answer.
//   Wrong Origin -> 403 {"error":"origin_not_allowed"}; 30 requests/minute/IP.
import { PROXY_BASE } from './proxy-image.js';

export function messagesToPrompt(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  const system = list.filter((m) => m && m.role === 'system').map((m) => String(m.content || '')).join('\n').trim();
  const rest = list.filter((m) => m && m.role !== 'system').map((m) => String(m.content || '')).join('\n\n').trim();
  return { prompt: rest, system };
}

export async function generateText({ prompt, system, maxTokens = 400, temperature, model, fetchImpl, timeoutMs = 60000 } = {}) {
  const text = String(prompt || '').trim();
  if (!text) return { ok: false, reason: 'emptyPrompt', message: 'مفيش نص مطلوب.' };
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!f) return { ok: false, reason: 'network', message: 'المتصفح مش قادر يتصل.' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const body = { prompt: text, max_tokens: Math.max(16, Math.min(2048, Number(maxTokens) || 400)) };
    if (system) body.system = String(system).slice(0, 4000);
    if (temperature != null) body.temperature = temperature;
    if (model) body.model = model;
    const res = await f(`${PROXY_BASE}/text`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (res.status === 429) return { ok: false, reason: 'rateLimited', message: 'السيرفر مسموح له ٣٠ طلب في الدقيقة — استنى دقيقة وجرّب تاني.' };
    if (res.status === 403) return { ok: false, reason: 'originNotAllowed', message: 'الطلب جاي من أصل غير مسموح.' };
    let json = null;
    try { json = await res.json(); } catch { json = null; }
    if (!res.ok || !json || json.ok === false) {
      return { ok: false, reason: 'proxyError', message: `السيرفر رجّع ${res.status}` };
    }
    const answer = json?.result?.choices?.[0]?.message?.content;
    if (!answer || !String(answer).trim()) return { ok: false, reason: 'emptyAnswer', message: 'السيرفر رجّع رد فاضي.' };
    return { ok: true, text: String(answer).trim(), model: json.model || json?.result?.model || '', ms: Number(json.ms) || 0, provider: 'worker' };
  } catch (err) {
    if (timer) clearTimeout(timer);
    const why = String(err && err.message || err);
    return { ok: false, reason: /abort/i.test(why) ? 'timeout' : 'network', message: /abort/i.test(why) ? 'السيرفر اتأخر — جرّب تاني.' : 'مفيش اتصال بالسيرفر — جرّب تاني.' };
  }
}
