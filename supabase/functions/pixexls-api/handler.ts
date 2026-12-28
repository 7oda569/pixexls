// Pixexls HTTP API — the fallback path for agents that live outside the browser.
// It never controls a tab the user has open (the browser forbids that). It reads saved designs,
// runs the same engines the app runs, and answers with the same numbers.
//
// Auth: a per-agent bearer token. Only its SHA-256 hash is stored (see migration 0005). Scopes:
//   read      → ping, docs.list, docs.get
//   analyse   → geometry, layout, diagnose, report
//   write     → docs.save
// Every call is counted against a daily ceiling; over the ceiling the answer is 429.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geometry } from './engines/design-analysis.js';
import { diagnose, suggestFixes } from './engines/design-diagnosis.js';
import { layoutReport } from './engines/layout-intelligence.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey',
  'access-control-allow-methods': 'POST, OPTIONS'
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

async function sha256Hex(text: string) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const SCOPES: Record<string, string> = {
  ping: 'read',
  'docs.list': 'read',
  'docs.get': 'read',
  geometry: 'analyse',
  layout: 'analyse',
  diagnose: 'analyse',
  report: 'analyse',
  'docs.save': 'write'
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'methodNotAllowed' }, 405);

  const auth = req.headers.get('authorization') || '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  if (!token) return json({ ok: false, error: 'missingToken' }, 401);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ ok: false, error: 'serverNotConfigured' }, 503);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  const hash = await sha256Hex(token);
  const { data: authRows, error: authErr } = await db.rpc('pixexls_api_auth', { p_hash: hash });
  if (authErr) return json({ ok: false, error: 'authFailed', detail: authErr.message }, 500);
  const row = Array.isArray(authRows) ? authRows[0] : authRows;
  if (!row) return json({ ok: false, error: 'unknownToken' }, 401);
  // An unknown token is unauthenticated (401), not forbidden (403): the caller has to get a token.
  if (row.reason === 'unknownToken') return json({ ok: false, error: 'unknownToken' }, 401);
  if (row.reason === 'revoked') return json({ ok: false, error: 'revoked' }, 403);
  if (row.reason === 'limit') return json({ ok: false, error: 'rateLimited', limit: 'daily' }, 429);
  if (!row.allowed) return json({ ok: false, error: row.reason || 'notAllowed' }, 403);

  let body: any = {};
  try { body = await req.json(); } catch { return json({ ok: false, error: 'badJson' }, 400); }
  const action = String(body.action || 'ping');
  const needed = SCOPES[action];
  if (!needed) return json({ ok: false, error: 'unknownAction', action }, 400);
  const scopes: string[] = row.scopes || [];
  if (!scopes.includes(needed)) return json({ ok: false, error: 'scopeRequired', scope: needed }, 403);

  const meta = { agent: row.agent_name, scopes, remaining: row.remaining };

  if (action === 'ping') return json({ ok: true, ...meta, version: '1.0.0' });

  if (action === 'docs.list') {
    const { data, error } = await db.from('pixexls_api_docs').select('id,name,updated_at').order('updated_at', { ascending: false }).limit(50);
    if (error) return json({ ok: false, error: 'queryFailed', detail: error.message }, 500);
    return json({ ok: true, ...meta, docs: data || [] });
  }

  const doc = body.doc;
  if (action !== 'docs.save' && !doc) return json({ ok: false, error: 'docRequired' }, 400);

  if (action === 'geometry') {
    return json({ ok: true, ...meta, geometry: geometry(doc) });
  }

  if (action === 'layout') {
    const geo = geometry(doc);
    const analysis = { version: 1, colors: null, negative: null, geometry: geo, partial: true };
    const report = layoutReport({ doc, analysis, type: body.type || 'poster', goal: body.goal || 'attention' });
    return json({ ok: true, ...meta, layout: report });
  }

  if (action === 'diagnose') {
    const geo = geometry(doc);
    const analysis = { version: 1, colors: null, negative: null, geometry: geo, partial: true };
    const diagnosis = diagnose({ doc, analysis });
    const suggestions = suggestFixes({ doc, analysis, diagnosis }).suggestions;
    return json({ ok: true, ...meta, diagnosis, suggestions, partial: true, note: 'قياس هندسي بدون بكسلات — الألوان والفراغات محتاجة الصورة' });
  }

  if (action === 'report') {
    const geo = geometry(doc);
    const analysis = { version: 1, colors: null, negative: null, geometry: geo, partial: true };
    const diagnosis = diagnose({ doc, analysis });
    const lines = [
      `# ${doc.name || 'Untitled'} — ${doc.width}×${doc.height}`,
      '',
      `- طبقات: ${(doc.layers || []).length}`,
      `- هوامش: ${geo.margins.left}/${geo.margins.top}/${geo.margins.right}/${geo.margins.bottom}`,
      `- توازن: ${geo.balance.horizontal}/${geo.balance.vertical}`,
      '',
      '## التشخيص',
      ...diagnosis.issues.map((i: any) => `- ${i.title} — ${i.why} (ثقة ${i.confidence})`)
    ];
    return json({ ok: true, ...meta, report: lines.join('\n'), partial: true });
  }

  if (action === 'docs.save') {
    if (!doc) return json({ ok: false, error: 'docRequired' }, 400);
    const { data, error } = await db.from('pixexls_api_docs').insert({
      owner_token_id: row.agent_id,
      name: String(body.name || doc.name || 'Untitled').slice(0, 80),
      doc
    }).select('id').single();
    if (error) return json({ ok: false, error: 'saveFailed', detail: error.message }, 500);
    return json({ ok: true, ...meta, id: data.id });
  }

  return json({ ok: false, error: 'unhandled' }, 500);
});
