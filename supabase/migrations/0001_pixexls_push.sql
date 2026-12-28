-- Pixexls push + background sync. New tables only, prefixed, nothing in Canvix's own
-- tables is touched. RLS on with no policies: the only way in is the functions below.
create table if not exists public.pixexls_push_subs (
  endpoint     text primary key,
  p256dh       text not null,
  auth         text not null,
  device_token text not null,
  ua           text default '',
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  last_seen    timestamptz not null default now()
);
alter table public.pixexls_push_subs enable row level security;

create table if not exists public.pixexls_outbox (
  id           bigserial primary key,
  title        text not null,
  body         text not null default '',
  tag          text not null default '',
  url          text not null default '',
  device_token text,
  due_at       timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  sent_at      timestamptz,
  attempts     int not null default 0,
  last_error   text
);
alter table public.pixexls_outbox enable row level security;

create or replace function public.pixexls_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_token text, p_ua text default ''
) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(length(p_endpoint),0) < 20 or coalesce(length(p_p256dh),0) < 20 or coalesce(length(p_auth),0) < 8 then
    return false;
  end if;
  if coalesce(length(p_token),0) < 32 then return false; end if;
  insert into pixexls_push_subs (endpoint, p256dh, auth, device_token, ua, active, last_seen)
  values (left(p_endpoint, 800), p_p256dh, p_auth, left(p_token,64), left(coalesce(p_ua,''),180), true, now())
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, device_token = excluded.device_token,
        ua = excluded.ua, active = true, last_seen = now();
  return true;
end $$;

create or replace function public.pixexls_unsubscribe(p_endpoint text, p_token text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update pixexls_push_subs set active = false
   where endpoint = p_endpoint and device_token = p_token;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Only a device that is actually subscribed can queue a notification, and no device can
-- queue more than 20 an hour — an open anon key must not become a way to spam the list.
create or replace function public.pixexls_enqueue(
  p_token text, p_title text, p_body text default '', p_tag text default '',
  p_url text default '', p_delay_seconds int default 0
) returns boolean
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  if coalesce(length(p_token),0) < 32 then return false; end if;
  if coalesce(trim(p_title),'') = '' then return false; end if;
  if not exists (select 1 from pixexls_push_subs where device_token = p_token and active) then
    return false;
  end if;
  select count(*) into recent from pixexls_outbox
   where device_token = p_token and created_at > now() - interval '1 hour';
  if recent >= 20 then return false; end if;
  insert into pixexls_outbox (title, body, tag, url, device_token, due_at)
  values (left(p_title,120), left(coalesce(p_body,''),300), left(coalesce(p_tag,''),40),
          left(coalesce(p_url,''),300), p_token,
          now() + make_interval(secs => greatest(0, least(coalesce(p_delay_seconds,0), 86400))));
  return true;
end $$;

grant execute on function public.pixexls_subscribe(text,text,text,text,text) to anon, authenticated;
grant execute on function public.pixexls_unsubscribe(text,text) to anon, authenticated;
grant execute on function public.pixexls_enqueue(text,text,text,text,text,int) to anon, authenticated;
