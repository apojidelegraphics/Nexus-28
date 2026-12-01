-- Nexus '28 4.5.0 + Apoji Admin 3.6.0. Run in the Nexus Supabase project (SQL editor), after nexus-v4.4.4.sql.
-- Safe to run more than once.
--   1. Menu order for every agent AND classic model (Apoji Admin → Agent Settings → Menu order)
--   2. Nexus at Home counts for Apoji Admin (numbers only: no chats, names or anything private)
--   3. The smart home beta flag (Apoji Admin → Flags opens it up)
-- (Home Supabase has its own file, supabase/home-supabase.sql: that one goes in the user's OWN project, not here.)

-- =========================================================== 1. menu order, classic models too
-- p_order: [{ "agent": "paragon" }, { "agent": "classic:nexus-ai-2", "prompt_name": "Nexus.AI 2" }, …] top to bottom.
-- Classic models are matched by their prompt name in Nexus, so a new row keeps it.
create or replace function public.admin_agent_order_set_v2(p_order jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i int := 0; e jsonb; a text; pn text;
begin
  if not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  if jsonb_typeof(p_order) <> 'array' or jsonb_array_length(p_order) = 0 or jsonb_array_length(p_order) > 80 then raise exception 'Give the agents in order'; end if;
  for e in select * from jsonb_array_elements(p_order) loop
    i := i + 1;
    a := lower(trim(coalesce(e->>'agent', ''))); pn := nullif(left(trim(coalesce(e->>'prompt_name', '')), 80), '');
    if a !~ '^[a-z0-9][a-z0-9:_-]{1,39}$' then continue; end if;
    insert into public.agent_settings (agent, sort, prompt_name, updated_at, updated_by) values (a, i, pn, now(), auth.uid())
    on conflict (agent) do update set sort = excluded.sort, prompt_name = coalesce(public.agent_settings.prompt_name, excluded.prompt_name), updated_at = now(), updated_by = auth.uid();
  end loop;
  insert into public.moderation_log (action, performed_by, details) values ('agent_order', auth.uid(), jsonb_build_object('order', p_order));
  return jsonb_build_object('ok', true, 'n', i);
end $$;
revoke all on function public.admin_agent_order_set_v2(jsonb) from public, anon;
grant execute on function public.admin_agent_order_set_v2(jsonb) to authenticated;

-- =========================================================== 2. Nexus at Home counts
-- Each Nexus that's a home server (or uses one) sends a few numbers once a day. Only counts.
create table if not exists public.home_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'off' check (role in ('off', 'server', 'client')),
  devices int not null default 0 check (devices between 0 and 1000),
  agents int not null default 0 check (agents between 0 and 1000),
  family int not null default 0 check (family between 0 and 1000),
  kids int not null default 0 check (kids between 0 and 1000),
  backups boolean not null default false,
  home_supabase boolean not null default false,
  smart_home boolean not null default false,
  version text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.home_stats enable row level security;
drop policy if exists home_stats_own on public.home_stats;
create policy home_stats_own on public.home_stats for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.home_stats to authenticated;

create or replace function public.admin_home_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return (select jsonb_build_object(
    'servers', count(*) filter (where role = 'server'),
    'clients', count(*) filter (where role = 'client'),
    'devices', coalesce(sum(devices) filter (where role = 'server'), 0),
    'agents', coalesce(sum(agents) filter (where role = 'server'), 0),
    'family', coalesce(sum(family) filter (where role = 'server'), 0),
    'kids', coalesce(sum(kids) filter (where role = 'server'), 0),
    'backups', count(*) filter (where backups),
    'home_supabase', count(*) filter (where home_supabase),
    'smart_home', count(*) filter (where smart_home),
    'active_week', count(*) filter (where updated_at > now() - interval '7 days'),
    'versions', coalesce((select jsonb_object_agg(version, n) from (select version, count(*) n from public.home_stats where role <> 'off' group by version) v), '{}'::jsonb),
    'flag', (select stage from public.feature_flags where key = 'smart_home'))
    from public.home_stats where role <> 'off' or home_supabase or smart_home);
end $$;
revoke all on function public.admin_home_overview() from public, anon;
grant execute on function public.admin_home_overview() to authenticated;

-- =========================================================== 3. smart home starts as a high beta
insert into public.feature_flags (key, stage, title, description, min_version) values
  ('smart_home', 'beta', 'Smart home (Home Assistant)', 'Agents can see and control your Home Assistant devices. Locks, garage doors and alarms always ask first.', '4.5.0')
on conflict (key) do nothing;
