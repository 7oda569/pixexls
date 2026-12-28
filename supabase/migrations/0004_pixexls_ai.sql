-- AI proxy quota. The model key lives in Supabase Secrets and never reaches a browser; the
-- browser proves it is a registered device with the same token push already uses, and this
-- table keeps one device from turning the key into a free-for-all.
create table if not exists public.pixexls_ai_quota (
  device_token text not null,
  window_start timestamptz not null,
  used         int not null default 0,
  primary key (device_token, window_start)
);
alter table public.pixexls_ai_quota enable row level security;

-- Called only by the Edge Function (service role). Returns false when the device is unknown,
-- not subscribed, or over its hourly budget.
create or replace function public.pixexls_ai_take(p_token text, p_limit int default 30)
returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz := date_trunc('hour', now()); n int;
begin
  if coalesce(length(p_token), 0) < 32 then return false; end if;
  if not exists (select 1 from pixexls_push_subs where device_token = p_token and active) then
    return false;
  end if;
  insert into pixexls_ai_quota (device_token, window_start, used) values (p_token, w, 1)
  on conflict (device_token, window_start) do update set used = pixexls_ai_quota.used + 1
  returning used into n;
  delete from pixexls_ai_quota where window_start < now() - interval '2 days';
  return n <= greatest(1, least(coalesce(p_limit, 30), 200));
end $$;

revoke all on function public.pixexls_ai_take(text,int) from anon, authenticated;
