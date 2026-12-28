// Admin function — create and revoke API tokens without ever putting the service role in a browser.
// The caller must send the admin secret (set once in Supabase secrets); the service key stays here.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-admin-secret',
  'access-control-allow-methods': 'POST, OPTIONS'
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return 'pxa_' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'methodNotAllowed' }, 405);

  const expected = Deno.env.get('PIXEXLS_ADMIN_SECRET') || '';
  if (!expected) return json({ ok: false, error: 'adminSecretNotSet' }, 503);
  const given = req.headers.get('x-admin-secret') || '';
  if (!given || given !== expected) return json({ ok: false, error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ ok: false, error: 'serverNotConfigured' }, 503);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  let body: any = {};
  try { body = await req.json(); } catch { return json({ ok: false, error: 'badJson' }, 400); }
  const action = String(body.action || '');

  if (action === 'tokens.list') {
    const { data, error } = await db
      .from('pixexls_api_tokens')
      .select('id, agent_name, scopes, daily_limit, used_today, last_used_at, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return json({ ok: false, error: 'queryFailed', detail: error.message }, 500);
    return json({ ok: true, tokens: data || [] });
  }

  if (action === 'tokens.create') {
    const name = String(body.name || '').trim().slice(0, 60);
    if (!name) return json({ ok: false, error: 'nameRequired' }, 400);
    const scopes = (Array.isArray(body.scopes) ? body.scopes : ['read', 'analyse'])
      .filter((s: string) => ['read', 'analyse', 'write'].includes(s));
    if (!scopes.length) return json({ ok: false, error: 'scopesRequired' }, 400);
    const dailyLimit = Math.max(1, Math.min(100000, Number(body.dailyLimit) || 200));
    const token = randomToken();
    const hash = await sha256Hex(token);
    const { data, error } = await db
      .from('pixexls_api_tokens')
      .insert({ agent_name: name, token_hash: hash, scopes, daily_limit: dailyLimit })
      .select('id, agent_name, scopes, daily_limit, created_at')
      .single();
    if (error) return json({ ok: false, error: 'insertFailed', detail: error.message }, 500);
    // The plaintext token is returned once and never stored: only its hash is in the database.
    return json({ ok: true, token, row: data });
  }

  if (action === 'tokens.revoke') {
    const id = String(body.id || '');
    if (!id) return json({ ok: false, error: 'idRequired' }, 400);
    const { error } = await db.from('pixexls_api_tokens').delete().eq('id', id);
    if (error) return json({ ok: false, error: 'deleteFailed', detail: error.message }, 500);
    return json({ ok: true, revoked: id });
  }

  return json({ ok: false, error: 'unknownAction', action }, 400);
});
