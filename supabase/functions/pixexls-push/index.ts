// Pixexls push sender. Runs on a one-minute schedule (and can be called by hand with the
// trigger key). It never ships secrets to a browser: the VAPID private key and the
// trigger key live in this function's environment, and the RPCs it calls are gated by
// that same key.
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const TRIGGER_KEY = Deno.env.get('PUSH_TRIGGER_KEY') || '';
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') || '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:pixexls@example.com';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; }
})();

const CORS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'x-pixexls-key,content-type'
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });

async function rpc(fn: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`${fn}: ${res.status}`);
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!TRIGGER_KEY) return json({ ok: false, error: 'trigger-key-missing' }, 500);
  if ((req.headers.get('x-pixexls-key') || '') !== TRIGGER_KEY) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json({ ok: false, error: 'vapid-missing' }, 500);
  if (!SERVICE_KEY) return json({ ok: false, error: 'no-service-key' }, 500);
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  let rows: Array<Record<string, string | number>> = [];
  try {
    rows = (await rpc('pixexls_claim_pending', { p_key: TRIGGER_KEY, p_limit: 20 })) || [];
  } catch (err) {
    return json({ ok: false, error: String(err) }, 500);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const row of rows) {
    if (!row.endpoint || !row.p256dh || !row.auth) {
      skipped += 1;
      await rpc('pixexls_settle', { p_key: TRIGGER_KEY, p_id: row.id, p_error: 'no-subscription' }).catch(() => {});
      continue;
    }
    const payload = JSON.stringify({
      title: row.title, body: row.body, tag: row.tag, url: row.url || './'
    });
    try {
      await webpush.sendNotification(
        { endpoint: String(row.endpoint), keys: { p256dh: String(row.p256dh), auth: String(row.auth) } },
        payload
      );
      sent += 1;
      await rpc('pixexls_settle', { p_key: TRIGGER_KEY, p_id: row.id });
    } catch (err) {
      failed += 1;
      const code = (err as { statusCode?: number })?.statusCode || 0;
      // 404/410 means the browser threw that subscription away (reinstall, cleared data,
      // permission revoked). Keep it and every later send to it fails, so retire it here.
      if (code === 404 || code === 410) {
        await rpc('pixexls_drop_endpoint', { p_key: TRIGGER_KEY, p_endpoint: row.endpoint }).catch(() => {});
      }
      await rpc('pixexls_settle', { p_key: TRIGGER_KEY, p_id: row.id, p_error: `push ${code}` }).catch(() => {});
    }
  }
  return json({ ok: true, claimed: rows.length, sent, failed, skipped });
});
