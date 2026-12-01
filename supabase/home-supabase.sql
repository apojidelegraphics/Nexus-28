-- Nexus '28 Home Supabase (4.5.0). Run this in YOUR OWN Supabase project (supabase.com → your project → SQL Editor),
-- not in the Nexus project. Safe to run more than once. Then, in Nexus: Settings → Home → Home Supabase.
--
-- What it makes:
--   nexus_home_config   one row: the hash of your home key (Nexus makes the key; your project never sees it in plain text)
--   nexus_home_docs     your chats and Spaces (and room for more later), newest copy wins
--   five functions      nexus_home_setup / _check / _get / _put / _wipe. They check the home key; the tables are closed to
--                       everyone else (row level security on, no policies), so the anon key alone can't read anything.
create extension if not exists pgcrypto;

create table if not exists public.nexus_home_config (
  id int primary key default 1 check (id = 1),
  secret_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.nexus_home_docs (
  col text not null,
  id text not null,
  title text,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  device text,
  data jsonb,
  primary key (col, id)
);
create index if not exists nexus_home_docs_updated on public.nexus_home_docs (col, updated_at);
alter table public.nexus_home_config enable row level security;
alter table public.nexus_home_docs enable row level security;
revoke all on public.nexus_home_config from anon, authenticated;
revoke all on public.nexus_home_docs from anon, authenticated;

create or replace function public.nexus_home_hash(p_secret text) returns text
language sql immutable set search_path = public, extensions as $$ select encode(digest(coalesce(p_secret, ''), 'sha256'), 'hex') $$;
revoke all on function public.nexus_home_hash(text) from public, anon, authenticated;

create or replace function public.nexus_home_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select length(coalesce(p_secret, '')) >= 24 and exists (select 1 from public.nexus_home_config c where c.secret_hash = public.nexus_home_hash(p_secret))
$$;
revoke all on function public.nexus_home_ok(text) from public, anon, authenticated;

-- the first computer claims the project; later computers join with the same key
create or replace function public.nexus_home_setup(p_secret text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare h text := public.nexus_home_hash(p_secret);
begin
  if length(coalesce(p_secret, '')) < 24 then raise exception 'That home key is too short.'; end if;
  if exists (select 1 from public.nexus_home_config) then
    if exists (select 1 from public.nexus_home_config where secret_hash = h) then return jsonb_build_object('ok', true, 'joined', true); end if;
    raise exception 'This project is already set up with a different home key. Copy the home key from your other computer (Settings → Home → Home Supabase).';
  end if;
  insert into public.nexus_home_config (id, secret_hash) values (1, h);
  return jsonb_build_object('ok', true, 'joined', false);
end $$;

create or replace function public.nexus_home_check(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.nexus_home_ok(p_secret) then return jsonb_build_object('ok', false, 'version', 1, 'setUp', exists (select 1 from public.nexus_home_config)); end if;
  return jsonb_build_object('ok', true, 'version', 1, 'setUp', true,
    'chats', (select count(*) from public.nexus_home_docs where col = 'chats' and not deleted));
end $$;

create or replace function public.nexus_home_get(p_secret text, p_col text, p_since timestamptz, p_limit int default 200, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.nexus_home_ok(p_secret) then raise exception 'Wrong home key.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'updated_at', to_char(d.updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'deleted', d.deleted, 'device', d.device, 'data', d.data) order by d.updated_at)
    from (select * from public.nexus_home_docs where col = p_col and updated_at > coalesce(p_since, 'epoch') order by updated_at
          limit least(greatest(coalesce(p_limit, 200), 1), 1000) offset greatest(coalesce(p_offset, 0), 0)) d), '[]'::jsonb);
end $$;

create or replace function public.nexus_home_put(p_secret text, p_col text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare r jsonb; n int := 0;
begin
  if not public.nexus_home_ok(p_secret) then raise exception 'Wrong home key.'; end if;
  if p_col !~ '^[a-z_]{1,30}$' then raise exception 'Bad collection.'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 then raise exception 'Send up to 200 rows at a time.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if coalesce(r->>'id', '') = '' then continue; end if;
    insert into public.nexus_home_docs (col, id, title, updated_at, deleted, device, data)
    values (p_col, left(r->>'id', 120), left(coalesce(r->>'title', ''), 200), coalesce((r->>'updated_at')::timestamptz, now()), coalesce((r->>'deleted')::boolean, false), left(r->>'device', 80),
            case when coalesce((r->>'deleted')::boolean, false) then null else r->'data' end)
    on conflict (col, id) do update set title = excluded.title, updated_at = excluded.updated_at, deleted = excluded.deleted, device = excluded.device, data = excluded.data
      where public.nexus_home_docs.updated_at <= excluded.updated_at;   -- the newer copy wins
    n := n + 1;
  end loop;
  return n;
end $$;

-- start over (keeps the home key): Settings → Home → Home Supabase → Empty my project
create or replace function public.nexus_home_wipe(p_secret text) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if not public.nexus_home_ok(p_secret) then raise exception 'Wrong home key.'; end if;
  delete from public.nexus_home_docs; get diagnostics n = row_count; return n;
end $$;

grant execute on function public.nexus_home_setup(text), public.nexus_home_check(text), public.nexus_home_get(text, text, timestamptz, int, int),
  public.nexus_home_put(text, text, jsonb), public.nexus_home_wipe(text) to anon, authenticated;
