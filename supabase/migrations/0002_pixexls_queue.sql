-- The sender never needs a service key: it proves itself with the trigger key, and these
-- security-definer functions are the only way to read or settle the outbox.
create table if not exists public.pixexls_config (
  key   text primary key,
  value text not null
);
alter table public.pixexls_config enable row level security;

insert into public.pixexls_config (key, value)
values ('trigger_key', 'REPLACE_WITH_THE_TRIGGER_KEY_FROM_SUPABASE_SECRETS')
on conflict (key) do update set value = excluded.value;

create or replace function public.pixexls_claim_pending(p_key text, p_limit int default 20)
returns table (id bigint, title text, body text, tag text, url text, device_token text,
               endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  select (value = p_key) into ok from pixexls_config where key = 'trigger_key';
  if not coalesce(ok, false) then return; end if;
  return query
    with due as (
      select o.id from pixexls_outbox o
       where o.sent_at is null and o.due_at <= now() and o.attempts < 5
       order by o.id
       limit greatest(1, least(coalesce(p_limit,20), 100))
    ), bumped as (
      update pixexls_outbox o set attempts = o.attempts + 1
       from due where o.id = due.id
       returning o.*
    )
    select b.id, b.title, b.body, b.tag, b.url, b.device_token, s.endpoint, s.p256dh, s.auth
      from bumped b
      left join pixexls_push_subs s on s.device_token = b.device_token and s.active;
end $$;

create or replace function public.pixexls_settle(p_key text, p_id bigint, p_error text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  select (value = p_key) into ok from pixexls_config where key = 'trigger_key';
  if not coalesce(ok, false) then return false; end if;
  update pixexls_outbox
     set sent_at = case when p_error is null then now() else sent_at end,
         last_error = p_error
   where id = p_id;
  return true;
end $$;

revoke all on function public.pixexls_claim_pending(text,int) from anon, authenticated;
revoke all on function public.pixexls_settle(text,bigint,text) from anon, authenticated;
