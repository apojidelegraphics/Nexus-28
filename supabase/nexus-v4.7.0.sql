-- Nexus '28 4.7.0 + Apoji Admin 3.8.0: run once in the Supabase SQL editor (Nexus project), after nexus-v4.6.0.sql.
-- Safe to run again.
--   1. Apoji News accounts: your reading (saved posts, groups, highlights, notes, progress, text size) follows you across
--      browsers and into Nexus; follow topics (a Nexus notification and/or an email); reactions; comments with your
--      Nexus name and picture, moderated in Apoji Admin; more Gladius questions when you're signed in.
--   2. Crash reports: Nexus and Apoji Admin send errors here (no chats, no keys, no personal details); the Apoji Team
--      sees them in Apoji Admin → Crash reports.

-- =========================================================== 1a. your reading, follows and notification choices
create table if not exists public.news_reader (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) < 400000),   -- bookmarks, groups, hl.<post>, read, size
  topics text[] not null default '{}',                                               -- 'updates', 'articles' or a category (Launch, News…)
  notify boolean not null default true,                                              -- a Nexus notification for new posts you follow
  email boolean not null default false,                                              -- an email when the Apoji Team sends one
  last_seen timestamptz,                                                             -- newest post you've been told about
  updated_at timestamptz not null default now()
);
alter table public.news_reader enable row level security;
drop policy if exists news_reader_own on public.news_reader;
create policy news_reader_own on public.news_reader for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.news_reader to authenticated;
revoke all on public.news_reader from anon;

-- =========================================================== 1b. reactions (a post's key: 'a:<slug>' or 'u:<version>')
create table if not exists public.news_reactions (
  key text not null check (key ~ '^(a:[a-z0-9][a-z0-9-]{0,79}|u:\d+\.\d+\.\d+)$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('fire', 'love', 'mind', 'clap', 'idea')),
  created_at timestamptz not null default now(),
  primary key (key, user_id, kind)
);
alter table public.news_reactions enable row level security;
revoke all on public.news_reactions from anon, authenticated;   -- only through the functions below (nobody sees who reacted)

-- =========================================================== 1c. comments
create table if not exists public.news_comments (
  id bigint generated always as identity primary key,
  key text not null check (key ~ '^(a:[a-z0-9][a-z0-9-]{0,79}|u:\d+\.\d+\.\d+)$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id bigint references public.news_comments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'visible' check (status in ('visible', 'hidden', 'deleted')),
  reports int not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  moderated_by uuid references auth.users (id) on delete set null,
  moderated_at timestamptz
);
create index if not exists news_comments_key on public.news_comments (key, created_at);
alter table public.news_comments enable row level security;
revoke all on public.news_comments from anon, authenticated;     -- only through the functions below
create table if not exists public.news_comment_reports (
  comment_id bigint not null references public.news_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.news_comment_reports enable row level security;
revoke all on public.news_comment_reports from anon, authenticated;

-- is this person allowed to post? (not banned or suspended)
create or replace function public.news_can_post(p_uid uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null then return false; end if;
  if to_regclass('public.user_moderation') is not null then
    return not exists (select 1 from public.user_moderation m where m.user_id = p_uid and (m.status = 'banned' or (m.status = 'suspended' and (m.suspended_until is null or m.suspended_until > now()))));
  end if;
  return true;
end $$;

-- =========================================================== 1d. what the site and Nexus call
-- you: profile basics, your reading, follows and how much you've done
create or replace function public.news_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); r public.news_reader; p record;
begin
  if u is null then return null; end if;
  select * into r from public.news_reader where user_id = u;
  select id, username, coalesce(nickname, '') nickname, avatar_url, created_at into p from public.profiles where id = u;
  return jsonb_build_object('id', u, 'username', p.username, 'nickname', p.nickname, 'avatar_url', p.avatar_url, 'joined', p.created_at,
    'owner', coalesce(u = any(public.app_owner_ids()), false),
    'state', coalesce(r.state, '{}'::jsonb), 'topics', coalesce(to_jsonb(r.topics), '[]'::jsonb), 'notify', coalesce(r.notify, true), 'email', coalesce(r.email, false),
    'last_seen', r.last_seen, 'can_post', public.news_can_post(u),
    'stats', jsonb_build_object('reactions', (select count(*) from public.news_reactions where user_id = u),
      'comments', (select count(*) from public.news_comments where user_id = u and status = 'visible')));
exception when undefined_function then   -- app_owner_ids() is older than this database: skip the crown
  return jsonb_build_object('id', u, 'username', p.username, 'nickname', p.nickname, 'avatar_url', p.avatar_url, 'joined', p.created_at, 'owner', false,
    'state', coalesce(r.state, '{}'::jsonb), 'topics', coalesce(to_jsonb(r.topics), '[]'::jsonb), 'notify', coalesce(r.notify, true), 'email', coalesce(r.email, false),
    'last_seen', r.last_seen, 'can_post', public.news_can_post(u), 'stats', jsonb_build_object('reactions', 0, 'comments', 0));
end $$;

-- save your reading (the whole state; the site merges before it saves) and/or your follows
create or replace function public.news_save(p_state jsonb default null, p_topics text[] default null, p_notify boolean default null, p_email boolean default null, p_last_seen timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign in first'; end if;
  if p_state is not null and pg_column_size(p_state) >= 400000 then raise exception 'That''s a lot of highlights: remove a few first'; end if;
  insert into public.news_reader (user_id) values (u) on conflict do nothing;
  update public.news_reader set
    state = coalesce(p_state, state),
    topics = coalesce((select array_agg(distinct left(t, 40)) from unnest(p_topics) t where t ~ '^[A-Za-z][A-Za-z ]{1,39}$'), case when p_topics is null then topics else '{}' end),
    notify = coalesce(p_notify, notify), email = coalesce(p_email, email),
    last_seen = greatest(coalesce(p_last_seen, last_seen), last_seen), updated_at = now()
  where user_id = u;
  return jsonb_build_object('ok', true);
end $$;

-- reaction counts for some posts (anyone), and which ones are yours (signed in)
create or replace function public.news_reactions_for(p_keys text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, jsonb_build_object('counts', counts, 'mine', mine)), '{}'::jsonb) from (
    select key, jsonb_object_agg(kind, n) counts, coalesce(jsonb_agg(kind) filter (where mine), '[]'::jsonb) mine from (
      select key, kind, count(*) n, bool_or(user_id = auth.uid()) mine from public.news_reactions
      where key = any((coalesce(p_keys, '{}'))[1:200]) group by key, kind) x group by key) y;
$$;
-- react / take it back
create or replace function public.news_react(p_key text, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign in to react'; end if;
  if not public.news_can_post(u) then raise exception 'Your account can''t react right now'; end if;
  if exists (select 1 from public.news_reactions where key = p_key and user_id = u and kind = p_kind) then
    delete from public.news_reactions where key = p_key and user_id = u and kind = p_kind;
  else
    insert into public.news_reactions (key, user_id, kind) values (p_key, u, p_kind);
  end if;
  return public.news_reactions_for(array[p_key]) -> p_key;
end $$;

-- the comments on a post (visible ones), with each writer's Nexus name, picture and frame
create or replace function public.news_comments_for(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'parent', c.parent_id, 'body', case when c.status = 'visible' then c.body else '' end, 'status', c.status,
      'at', c.created_at, 'edited', c.edited_at, 'mine', c.user_id = auth.uid(),
      'who', jsonb_build_object('username', p.username, 'nickname', coalesce(p.nickname, ''), 'avatar_url', p.avatar_url, 'frame', s.frame, 'font', s.font, 'color', s.color))
    order by c.created_at), '[]'::jsonb)
  from public.news_comments c join public.profiles p on p.id = c.user_id left join public.profile_style s on s.user_id = c.user_id
  where c.key = p_key and (c.status = 'visible' or (c.status = 'deleted' and exists (select 1 from public.news_comments r where r.parent_id = c.id and r.status = 'visible')));
$$;
create or replace function public.news_comment_counts(p_keys text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, n), '{}'::jsonb) from (select key, count(*) n from public.news_comments where status = 'visible' and key = any((coalesce(p_keys, '{}'))[1:200]) group by key) x;
$$;
create or replace function public.news_comment_add(p_key text, p_body text, p_parent bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b text := btrim(coalesce(p_body, '')); new_id bigint;
begin
  if u is null then raise exception 'Sign in to comment'; end if;
  if not public.news_can_post(u) then raise exception 'Your account can''t comment right now'; end if;
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'A comment is 1 to 2,000 characters'; end if;
  if (select count(*) from public.news_comments where user_id = u and created_at > now() - interval '10 minutes') >= 8 then raise exception 'That''s a lot of comments: take a breather and try again in a few minutes'; end if;
  if p_parent is not null and not exists (select 1 from public.news_comments where id = p_parent and key = p_key and parent_id is null) then raise exception 'You can only reply to a comment on this post'; end if;
  insert into public.news_comments (key, user_id, parent_id, body) values (p_key, u, p_parent, b) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
create or replace function public.news_comment_edit(p_id bigint, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b text := btrim(coalesce(p_body, ''));
begin
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'A comment is 1 to 2,000 characters'; end if;
  update public.news_comments set body = b, edited_at = now() where id = p_id and user_id = auth.uid() and status = 'visible';
  if not found then raise exception 'That comment can''t be edited'; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.news_comment_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.news_comments set status = 'deleted', body = '[deleted]' where id = p_id and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'That comment can''t be deleted'; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.news_comment_report(p_id bigint, p_reason text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign in to report'; end if;
  insert into public.news_comment_reports (comment_id, user_id, reason) values (p_id, u, left(coalesce(p_reason, ''), 300)) on conflict do nothing;
  if found then update public.news_comments set reports = reports + 1 where id = p_id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Apoji Admin: moderate comments, and who gets the email for a topic
create or replace function public.admin_news_comments(p_filter text default 'reported') returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'reports')::int desc, x->>'at' desc) from (
    select jsonb_build_object('id', c.id, 'key', c.key, 'body', c.body, 'status', c.status, 'reports', c.reports, 'at', c.created_at, 'edited', c.edited_at, 'parent', c.parent_id,
      'username', p.username, 'user_id', c.user_id, 'title', coalesce((select a.title from public.articles a where 'a:' || a.slug = c.key), c.key),
      'reasons', coalesce((select jsonb_agg(r.reason) from public.news_comment_reports r where r.comment_id = c.id and r.reason <> ''), '[]'::jsonb)) x
    from public.news_comments c left join public.profiles p on p.id = c.user_id
    where case p_filter when 'reported' then c.reports > 0 and c.status = 'visible' when 'hidden' then c.status = 'hidden' when 'all' then true else c.status = 'visible' end
    order by c.created_at desc limit 300) q), '[]'::jsonb);
end $$;
create or replace function public.admin_news_comment_set(p_id bigint, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('visible', 'hidden', 'deleted') then raise exception 'Unknown status'; end if;
  update public.news_comments set status = p_status, reports = case when p_status = 'visible' then 0 else reports end, moderated_by = auth.uid(), moderated_at = now() where id = p_id;
  if p_status = 'visible' then delete from public.news_comment_reports where comment_id = p_id; end if;
  insert into public.moderation_log (action, performed_by, details) values ('news_comment_' || p_status, auth.uid(), jsonb_build_object('comment', p_id));
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.admin_news_followers(p_topic text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'email', u.email, 'name', coalesce(nullif(p.nickname, ''), p.username, 'there')))
    from public.news_reader r join auth.users u on u.id = r.user_id left join public.profiles p on p.id = r.user_id
    where r.email and u.email is not null and (p_topic = any(r.topics) or 'all' = any(r.topics) or (p_topic not in ('updates') and 'articles' = any(r.topics)))), '[]'::jsonb);
end $$;
create or replace function public.admin_news_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object('readers', (select count(*) from public.news_reader), 'emails', (select count(*) from public.news_reader where email),
    'comments', (select count(*) from public.news_comments where status = 'visible'), 'reported', (select count(*) from public.news_comments where reports > 0 and status = 'visible'),
    'reactions', (select count(*) from public.news_reactions),
    'by_post', coalesce((select jsonb_object_agg(key, n) from (select key, count(*) n from public.news_reactions group by key) x), '{}'::jsonb));
end $$;

revoke all on function public.news_me(), public.news_save(jsonb, text[], boolean, boolean, timestamptz), public.news_react(text, text), public.news_comment_add(text, text, bigint),
  public.news_comment_edit(bigint, text), public.news_comment_delete(bigint), public.news_comment_report(bigint, text),
  public.admin_news_comments(text), public.admin_news_comment_set(bigint, text), public.admin_news_followers(text), public.admin_news_stats() from public, anon;
grant execute on function public.news_me(), public.news_save(jsonb, text[], boolean, boolean, timestamptz), public.news_react(text, text), public.news_comment_add(text, text, bigint),
  public.news_comment_edit(bigint, text), public.news_comment_delete(bigint), public.news_comment_report(bigint, text),
  public.admin_news_comments(text), public.admin_news_comment_set(bigint, text), public.admin_news_followers(text), public.admin_news_stats() to authenticated;
grant execute on function public.news_reactions_for(text[]), public.news_comments_for(text), public.news_comment_counts(text[]) to anon, authenticated;
revoke all on function public.news_can_post(uuid) from public, anon, authenticated;

-- more Gladius when you're signed in: the "Archive Intelligence" row's daily limit is the signed-in one (110 by default)
update public.ai_prompts set daily_limit = 110 where name = 'gladius_all' and daily_limit is null;

-- =========================================================== 2. crash reports
create table if not exists public.crash_reports (
  id bigint generated always as identity primary key,
  app text not null check (app in ('nexus', 'admin', 'n28c', 'test_run', 'news', 'aargon3')),
  version text not null default '' check (char_length(version) <= 20),
  platform text not null default '' check (char_length(platform) <= 40),
  kind text not null default 'error' check (kind in ('error', 'crash', 'renderer', 'unhandled', 'hang')),
  message text not null check (char_length(message) between 1 and 500),
  stack text not null default '' check (char_length(stack) <= 4000),
  where_ text not null default '' check (char_length(where_) <= 120),
  fingerprint text not null check (char_length(fingerprint) <= 64),
  user_id uuid references auth.users (id) on delete set null,
  count int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'seen', 'fixed', 'ignored')),
  fixed_in text,
  note text not null default ''
);
create unique index if not exists crash_reports_fp on public.crash_reports (app, version, fingerprint);
alter table public.crash_reports enable row level security;
revoke all on public.crash_reports from anon, authenticated;
-- the apps send one row per kind of error and version (repeats only bump the count); at most 300 new kinds a day
create or replace function public.crash_report(p_app text, p_version text, p_platform text, p_kind text, p_message text, p_stack text, p_where text, p_fingerprint text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_app is null or p_fingerprint is null or coalesce(btrim(p_message), '') = '' then return jsonb_build_object('ok', false); end if;
  update public.crash_reports set count = count + 1, last_at = now(), status = case when status = 'fixed' then 'new' else status end
    where app = p_app and version = left(coalesce(p_version, ''), 20) and fingerprint = left(p_fingerprint, 64);
  if found then return jsonb_build_object('ok', true); end if;
  if (select count(*) from public.crash_reports where first_at > now() - interval '1 day') >= 300 then return jsonb_build_object('ok', false, 'full', true); end if;
  insert into public.crash_reports (app, version, platform, kind, message, stack, where_, fingerprint, user_id)
  values (p_app, left(coalesce(p_version, ''), 20), left(coalesce(p_platform, ''), 40), case when p_kind in ('error', 'crash', 'renderer', 'unhandled', 'hang') then p_kind else 'error' end,
    left(p_message, 500), left(coalesce(p_stack, ''), 4000), left(coalesce(p_where, ''), 120), left(p_fingerprint, 64), auth.uid())
  on conflict (app, version, fingerprint) do update set count = public.crash_reports.count + 1, last_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.crash_report(text, text, text, text, text, text, text, text) from public;
grant execute on function public.crash_report(text, text, text, text, text, text, text, text) to anon, authenticated;
create or replace function public.admin_crash_reports(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' || jsonb_build_object('people', (select count(distinct x.user_id) from public.crash_reports x where x.fingerprint = c.fingerprint)) order by c.last_at desc)
    from public.crash_reports c where case p_status when 'open' then c.status in ('new', 'seen') when 'all' then true else c.status = p_status end limit 500), '[]'::jsonb);
end $$;
create or replace function public.admin_crash_set(p_id bigint, p_status text, p_fixed_in text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('new', 'seen', 'fixed', 'ignored') then raise exception 'Unknown status'; end if;
  update public.crash_reports set status = p_status, fixed_in = coalesce(nullif(p_fixed_in, ''), fixed_in), note = coalesce(p_note, note) where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.admin_crash_clear(p_days int default 30) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  delete from public.crash_reports where status in ('fixed', 'ignored') and last_at < now() - make_interval(days => greatest(1, p_days));
  get diagnostics n = row_count; return jsonb_build_object('ok', true, 'removed', n);
end $$;
revoke all on function public.admin_crash_reports(text), public.admin_crash_set(bigint, text, text, text), public.admin_crash_clear(int) from public, anon;
grant execute on function public.admin_crash_reports(text), public.admin_crash_set(bigint, text, text, text), public.admin_crash_clear(int) to authenticated;
