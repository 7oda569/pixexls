-- Deliver queued notifications every minute, even with the app closed.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('pixexls-push-every-minute') where exists (select 1 from cron.job where jobname = 'pixexls-push-every-minute');

select cron.schedule(
  'pixexls-push-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_LxXOxgkqiw_zRK3tNRdKXw_jPVmyrBs',
      'Authorization', 'Bearer sb_publishable_LxXOxgkqiw_zRK3tNRdKXw_jPVmyrBs',
      'x-pixexls-key', 'REPLACE_WITH_THE_TRIGGER_KEY_FROM_SUPABASE_SECRETS'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
  $$
);

select jobid, jobname, schedule, active from cron.job where jobname = 'pixexls-push-every-minute';
