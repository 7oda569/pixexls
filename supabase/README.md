# Server side of Pixexls push

This folder is the source of what runs on the Supabase project the app uses
(`teomcmttjgnibngkgpin`, the project that already existed for Canvix — no new project).

- `migrations/0001_pixexls_push.sql` — tables `pixexls_push_subs`, `pixexls_outbox`,
  `pixexls_config`, RLS on with no read policies, and the three functions the browser calls.
- `migrations/0002_pixexls_queue.sql` — the config row and the two functions only the sender
  may call (gated by the trigger key, revoked from `anon`).
- `migrations/0003_pixexls_cron.sql` — `pg_cron` job that calls the function every minute.
- `functions/pixexls-push/index.ts` — the Edge Function (VAPID + `npm:web-push`).

**Secrets live only in Supabase Secrets:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT`, `PUSH_TRIGGER_KEY`. The private VAPID key is never in this repo and never in
the browser. The trigger key in the SQL files is a placeholder — the live value is the secret.
