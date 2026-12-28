// Pixexls AI proxy. The model key lives in Supabase Secrets, never in the browser: the page
// sends its device token, this function checks it against the registered devices, counts the
// call against an hourly budget, and only then talks to the provider.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; }
})();
const AI_API_KEY = Deno.env.get('AI_API_KEY') || '';
const AI_BASE_URL = (Deno.env.get('AI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
const AI_MODEL = Deno.env.get('AI_MODEL') || '';
const AI_LIMIT_PER_HOUR = Number(Deno.env.get('AI_LIMIT_PER_HOUR') || '30');

const CORS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,apikey,content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });
const providerHost = (() => { try { return new URL(AI_BASE_URL).host; } catch { return ''; } })();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // Status says whether a key is configured and which model — never the key itself.
  if (req.method === 'GET') {
    return json({ ok: true, configured: !!AI_API_KEY, provider: providerHost, model: AI_MODEL || 'default', limitPerHour: AI_LIMIT_PER_HOUR });
  }
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (!AI_API_KEY) return json({ ok: false, error: 'not-configured' }, 503);
  if (!SERVICE_KEY) return json({ ok: false, error: 'no-service-key' }, 500);

  let body: { device_token?: string; messages?: Array<{ role: string; content: string }>; model?: string; temperature?: number };
  try { body = await req.json(); } catch { return json({ ok: false, error: 'bad-json' }, 400); }
  const token = String(body.device_token || '');
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (token.length < 32) return json({ ok: false, error: 'no-device' }, 400);
  if (!messages.length) return json({ ok: false, error: 'no-messages' }, 400);
  // Keep the prompt bounded: this is a design assistant, not a document pipeline.
  const trimmed = messages.slice(-12).map((m) => ({ role: String(m.role || 'user'), content: String(m.content || '').slice(0, 6000) }));

  const supa = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data: allowed, error: quotaErr } = await supa.rpc('pixexls_ai_take', { p_token: token, p_limit: AI_LIMIT_PER_HOUR });
  if (quotaErr) return json({ ok: false, error: 'quota-check', message: quotaErr.message }, 500);
  if (!allowed) return json({ ok: false, error: 'quota' }, 429);

  try {
    const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${AI_API_KEY}` },
      body: JSON.stringify({ model: String(body.model || AI_MODEL || 'default'), messages: trimmed, temperature: Number.isFinite(body.temperature) ? body.temperature : 0.7 })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return json({ ok: false, error: 'upstream', status: res.status, message: String(data?.error?.message || '').slice(0, 300) }, 502);
    }
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') return json({ ok: false, error: 'bad-answer' }, 502);
    return json({ ok: true, text, model: String(body.model || AI_MODEL || 'default') });
  } catch (err) {
    return json({ ok: false, error: 'network', message: String(err) }, 502);
  }
});
