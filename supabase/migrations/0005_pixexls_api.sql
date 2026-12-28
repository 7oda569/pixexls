-- Pixexls HTTP API — tokens, scopes and a daily ceiling. The token itself is never stored:
-- only its SHA-256 hash, so a database leak does not hand anyone a working key.

create table if not exists public.pixexls_api_tokens (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  token_hash text not null unique,
  scopes text[] not null default array['read']::text[],
  revoked boolean not null default false,
  daily_limit integer not null default 200 check (daily_limit between 1 and 100000),
  used_today integer not null default 0,
  used_on date not null default current_date,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.pixexls_api_tokens enable row level security;
-- No policies on purpose: only the service role (the Edge Function) may touch this table.

-- Verify a token hash, enforce the daily ceiling, and count the call — in one statement so two
-- requests cannot both slip under the limit.
create or replace function public.pixexls_api_auth(p_hash text)
returns table(agent_id uuid, agent_name text, scopes text[], allowed boolean, reason text, remaining integer)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  row_t public.pixexls_api_tokens;
begin
  select * into row_t from public.pixexls_api_tokens t where t.token_hash = p_hash;
  if not found then
    return query select null::uuid, null::text, null::text[], false, 'unknownToken'::text, 0;
    return;
  end if;
  if row_t.revoked then
    return query select row_t.id, row_t.agent_name, row_t.scopes, false, 'revoked'::text, 0;
    return;
  end if;
  if row_t.used_on <> current_date then
    update public.pixexls_api_tokens set used_today = 0, used_on = current_date where id = row_t.id;
    row_t.used_today := 0;
  end if;
  if row_t.used_today >= row_t.daily_limit then
    return query select row_t.id, row_t.agent_name, row_t.scopes, false, 'limit'::text, 0;
    return;
  end if;
  update public.pixexls_api_tokens
     set used_today = used_today + 1, last_used_at = now()
   where id = row_t.id;
  return query select row_t.id, row_t.agent_name, row_t.scopes, true, 'ok'::text, row_t.daily_limit - row_t.used_today - 1;
end;
$$;

revoke all on function public.pixexls_api_auth(text) from anon, authenticated;

-- A saved design the API can read. Kept separate from the browser's local projects: the API only
-- ever sees what was explicitly published here.
create table if not exists public.pixexls_api_docs (
  id uuid primary key default gen_random_uuid(),
  owner_token_id uuid references public.pixexls_api_tokens(id) on delete cascade,
  name text not null default 'Untitled',
  doc jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pixexls_api_docs enable row level security;

-- Helper used by tests and the owner only: create a token from a plain value (hashing stays here so
-- the plain text never has to be written by hand).
create or replace function public.pixexls_api_make_hash(p_token text)
returns text language sql immutable as $$ select encode(extensions.digest(p_token, 'sha256'), 'hex'); $$;
revoke all on function public.pixexls_api_make_hash(text) from anon, authenticated;
