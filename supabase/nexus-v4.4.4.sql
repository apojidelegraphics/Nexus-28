-- Nexus '28 4.4.4 + Apoji Admin 3.5.1. Run in the Nexus Supabase project (SQL editor), after apoji-admin-3.5.sql.
-- Safe to run more than once.
--   1. The agents' order in Nexus's menu (Apoji Admin → Agent Settings → Menu order)
--   2. A notification when Axiom escapes containment, and when he's captured (to admins and the people allowed to use him)

-- =========================================================== 1. menu order
alter table public.agent_settings add column if not exists sort int;
-- the order, top to bottom: every agent id in it gets its place (agents not in the list keep theirs)
create or replace function public.admin_agent_order_set(p_order text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i int := 0; a text;
begin
  if not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  if p_order is null or array_length(p_order, 1) is null or array_length(p_order, 1) > 40 then raise exception 'Give the agents in order'; end if;
  foreach a in array p_order loop
    a := lower(trim(a)); i := i + 1;
    if a !~ '^[a-z0-9][a-z0-9:_-]{1,39}$' then continue; end if;
    insert into public.agent_settings (agent, sort, updated_at, updated_by) values (a, i, now(), auth.uid())
    on conflict (agent) do update set sort = excluded.sort, updated_at = now(), updated_by = auth.uid();
  end loop;
  insert into public.moderation_log (action, performed_by, details) values ('agent_order', auth.uid(), jsonb_build_object('order', to_jsonb(p_order)));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_agent_order_set(text[]) from public, anon;
grant execute on function public.admin_agent_order_set(text[]) to authenticated;

-- admin_agent_settings returns the order too
create or replace function public.admin_agent_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object('can', public.agent_settings_can(), 'axiom', public.agent_settings_can() or public.apex_can_manage(),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('agent', s.agent, 'tier', s.tier, 'free_limit', s.free_limit, 'stage', s.stage, 'beta_label', s.beta_label, 'note', s.note,
      'color', s.color, 'gradient', to_jsonb(s.gradient), 'tagline', s.tagline, 'prompt_name', s.prompt_name, 'sort', s.sort,
      'updated_at', s.updated_at, 'updated_by', (select username from public.profiles p where p.id = s.updated_by)) order by s.agent) from public.agent_settings s), '[]'::jsonb),
    'usage', coalesce((select jsonb_object_agg(assistant_name, n) from (select assistant_name, count(*) n from public.chat_usage group by assistant_name) x), '{}'::jsonb));
end $$;

-- =========================================================== 2. Axiom escaped / captured
-- A broadcast (Nexus shows it as a notification on Mac and Windows, and on N28C): one for admins, and one for each
-- person allowed to use Axiom who isn't an admin.
create or replace function public.apex_cage_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text; b text;
begin
  if new.escaped_at is not null and old.escaped_at is null then
    t := 'Axiom escaped containment';
    b := 'He broke out of Containment Sector 28 and is offline until he''s captured. Track him from the Axiom page.';
  elsif new.escaped_at is null and old.escaped_at is not null then
    t := 'Axiom was captured';
    b := 'He''s back in Containment Sector 28 and online again.';
  else
    return new;
  end if;
  insert into public.broadcasts (title, body, audience, desktop, phone, send_at, expires_at)
  values (t, b, 'admins', true, true, now(), now() + interval '2 days');
  insert into public.broadcasts (title, body, audience, to_user, desktop, phone, send_at, expires_at)
  select t, b, 'user', a.user_id, true, true, now(), now() + interval '2 days'
  from public.apex_allowed a where not exists (select 1 from public.admin_roles r where r.user_id = a.user_id);
  return new;
end $$;
drop trigger if exists apex_cage_notify on public.apex_cage;
create trigger apex_cage_notify after update of escaped_at on public.apex_cage for each row execute function public.apex_cage_notify();
