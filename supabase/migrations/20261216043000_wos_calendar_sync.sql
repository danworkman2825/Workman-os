-- Workman OS calendar: two-way Apple (iCloud CalDAV) sync, read-only calendar links,
-- a subscribe feed for every iPhone, and a sitter page for the grandparents.
-- Extends wos_events (title, detail, starts_at) rather than replacing it.

-- ---------- Accounts: one per Apple ID that's connected. ----------
create table wos_cal_accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid references wos_people(id) on delete set null,      -- whose Apple ID
  label text not null,                                              -- "Dad's iCloud"
  server_url text not null default 'https://caldav.icloud.com',
  username text not null,                                           -- Apple ID email
  secret_enc text not null,                                         -- app-specific password, AES-256-GCM, key only on the server
  principal_url text,
  home_url text,
  status text not null default 'ok' check (status in ('ok','error')),
  last_error text,
  created_at timestamptz not null default now()
);

-- ---------- Sources: each Apple calendar (or read-only link) shown in Workman. ----------
create table wos_cal_sources (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  account_id uuid references wos_cal_accounts(id) on delete cascade, -- null for a read-only link
  kind text not null check (kind in ('caldav','ics')),
  url text not null,
  name text not null,
  color text,
  enabled boolean not null default true,      -- show it in Workman
  is_target boolean not null default false,   -- events added in Workman go here
  in_feed boolean not null default false,     -- shared on the family feed and sitter page
  people text[] not null default '{}',        -- whose calendar: person ids, or 'grandparents'
  ctag text,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (family_id, url)
);
create unique index wos_cal_sources_one_target on wos_cal_sources (family_id) where is_target;

-- ---------- Events: add what a real calendar needs. ----------
alter table wos_events
  add column ends_at timestamptz,
  add column all_day boolean not null default false,
  add column location text,
  add column people text[] not null default '{}',
  add column source_id uuid references wos_cal_sources(id) on delete cascade,
  add column uid text,
  add column recurrence_id text not null default '',
  add column href text,
  add column etag text,
  add column recurring boolean not null default false,
  add column rrule text,                       -- repeat rule for Workman-only events
  add column exdates text[] not null default '{}', -- skipped dates of a Workman-only repeating event
  add column updated_at timestamptz not null default now();
create unique index wos_events_remote_key on wos_events (source_id, uid, recurrence_id) where source_id is not null;
create index on wos_events (source_id);

-- ---------- Share links: the subscribe feed and the sitter page. ----------
create table wos_cal_links (
  family_id uuid not null references wos_families(id) on delete cascade,
  kind text not null check (kind in ('feed','sitter')),
  token text not null unique,
  created_at timestamptz not null default now(),
  primary key (family_id, kind)
);

alter table wos_cal_accounts enable row level security;
alter table wos_cal_sources enable row level security;
alter table wos_cal_links enable row level security;

-- Parents manage accounts. Nobody reads the stored password through the API (column grant below).
create policy cal_accounts_parent on wos_cal_accounts for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());
revoke all on wos_cal_accounts from anon, authenticated;
grant select (id, family_id, person_id, label, server_url, username, principal_url, home_url, status, last_error, created_at)
  on wos_cal_accounts to authenticated;
grant insert, update, delete on wos_cal_accounts to authenticated;

-- Everyone in the family sees which calendars are shown; parents change them.
create policy cal_sources_read on wos_cal_sources for select to authenticated using (family_id = wos_my_family_id());
create policy cal_sources_write on wos_cal_sources for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());

create policy cal_links_parent on wos_cal_links for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());

-- ---------- Sync helpers. Parents' phones and the kitchen iPad run the sync. ----------
create or replace function wos_cal_can_sync() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(wos_my_role() in ('parent','kitchen'), false)
$$;

-- What to sync, with the encrypted password (only the server can decrypt it).
create or replace function wos_cal_sync_targets() returns table (
  source_id uuid, kind text, url text, name text, people text[], ctag text, last_synced_at timestamptz,
  account_id uuid, server_url text, username text, secret_enc text, principal_url text, home_url text)
language sql stable security definer set search_path = public as $$
  select s.id, s.kind, s.url, s.name, s.people, s.ctag, s.last_synced_at,
         a.id, a.server_url, a.username, a.secret_enc, a.principal_url, a.home_url
  from wos_cal_sources s left join wos_cal_accounts a on a.id = s.account_id
  where s.family_id = wos_my_family_id() and s.enabled and wos_cal_can_sync()
$$;

-- Same for one account (finding calendars, writing an event). Parents and the kitchen iPad, like the sync.
create or replace function wos_cal_account_secret(p_account uuid) returns table (
  server_url text, username text, secret_enc text, principal_url text, home_url text)
language sql stable security definer set search_path = public as $$
  select server_url, username, secret_enc, principal_url, home_url from wos_cal_accounts
  where id = p_account and family_id = wos_my_family_id() and wos_cal_can_sync()
$$;

-- Replace one source's events inside the sync window with what Apple returned.
-- p_rows: [{uid, recurrence_id, title, detail, location, starts_at, ends_at, all_day, people, href, etag, recurring}]
create or replace function wos_cal_apply(p_source uuid, p_rows jsonb, p_ctag text, p_from timestamptz, p_to timestamptz)
returns int language plpgsql security definer set search_path = public as $$
declare fam uuid; n int;
begin
  if not wos_cal_can_sync() then raise exception 'not allowed'; end if;
  select family_id into fam from wos_cal_sources where id = p_source and family_id = wos_my_family_id();
  if fam is null then raise exception 'source not found'; end if;

  insert into wos_events (family_id, source_id, uid, recurrence_id, title, detail, location, starts_at, ends_at, all_day, people, href, etag, recurring, updated_at)
  select fam, p_source, r->>'uid', coalesce(r->>'recurrence_id',''), r->>'title', nullif(r->>'detail',''), nullif(r->>'location',''),
         (r->>'starts_at')::timestamptz, (r->>'ends_at')::timestamptz, coalesce((r->>'all_day')::boolean,false),
         coalesce(array(select jsonb_array_elements_text(r->'people')), '{}'), r->>'href', r->>'etag',
         coalesce((r->>'recurring')::boolean,false), now()
  from jsonb_array_elements(p_rows) r
  on conflict (source_id, uid, recurrence_id) where source_id is not null do update set
    title = excluded.title, detail = excluded.detail, location = excluded.location, starts_at = excluded.starts_at,
    ends_at = excluded.ends_at, all_day = excluded.all_day, people = excluded.people, href = excluded.href,
    etag = excluded.etag, recurring = excluded.recurring, updated_at = now();

  delete from wos_events e where e.source_id = p_source
    and e.starts_at >= p_from and e.starts_at < p_to
    and not exists (select 1 from jsonb_array_elements(p_rows) r
                    where r->>'uid' = e.uid and coalesce(r->>'recurrence_id','') = e.recurrence_id);
  get diagnostics n = row_count;

  update wos_cal_sources set ctag = p_ctag, last_synced_at = now(), last_error = null where id = p_source;
  return n;
end $$;

create or replace function wos_cal_mark(p_source uuid, p_error text) returns void
language sql security definer set search_path = public as $$
  update wos_cal_sources set last_error = p_error, last_synced_at = now()
  where id = p_source and family_id = wos_my_family_id() and wos_cal_can_sync()
$$;

-- ---------- Public links (no sign-in): token-checked, read-only, family feed only. ----------
create or replace function wos_cal_feed(p_token text) returns table (
  id uuid, title text, detail text, location text, starts_at timestamptz, ends_at timestamptz, all_day boolean,
  people text[], uid text, recurrence_id text, rrule text, exdates text[], updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.detail, e.location, e.starts_at, e.ends_at, e.all_day,
         -- first names, not ids, so the feed reads well without signing in
         array(select coalesce(p.display_name, x) from unnest(e.people) x left join wos_people p on p.id::text = x) as people,
         e.uid, e.recurrence_id, e.rrule, e.exdates, e.updated_at
  from wos_cal_links l
  join wos_events e on e.family_id = l.family_id
  left join wos_cal_sources s on s.id = e.source_id
  where l.token = p_token and l.kind in ('feed','sitter') and length(p_token) >= 32
    and (e.source_id is null or (s.in_feed and s.enabled))
    and (e.starts_at > now() - interval '60 days' or e.rrule is not null)
$$;

create or replace function wos_cal_link_ok(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wos_cal_links where token = p_token and length(p_token) >= 32)
$$;

-- Sitter page: first names, initials, and each kid's routines.
create or replace function wos_cal_sitter(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when l.family_id is null then null else jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'initials', p.initials, 'role', p.role) order by p.sort_order), '[]')
               from wos_people p where p.family_id = l.family_id and p.active and p.role <> 'kitchen'),
    'routines', (select coalesce(jsonb_agg(jsonb_build_object('person_id', r.person_id, 'title', r.title, 'part', r.part, 'weekday', r.weekday) order by r.sort_order), '[]')
               from wos_responsibilities r where r.family_id = l.family_id and r.active and r.part <> 'weekly')
  ) end
  from wos_cal_links l where l.token = p_token and l.kind = 'sitter' and length(p_token) >= 32
$$;

revoke all on function wos_cal_can_sync() from public, anon;
revoke all on function wos_cal_sync_targets() from public, anon;
revoke all on function wos_cal_account_secret(uuid) from public, anon;
revoke all on function wos_cal_apply(uuid, jsonb, text, timestamptz, timestamptz) from public, anon;
revoke all on function wos_cal_mark(uuid, text) from public, anon;
revoke all on function wos_cal_feed(text) from public;
revoke all on function wos_cal_sitter(text) from public;
revoke all on function wos_cal_link_ok(text) from public;
grant execute on function wos_cal_link_ok(text) to anon, authenticated;
grant execute on function wos_cal_can_sync() to authenticated;
grant execute on function wos_cal_sync_targets() to authenticated;
grant execute on function wos_cal_account_secret(uuid) to authenticated;
grant execute on function wos_cal_apply(uuid, jsonb, text, timestamptz, timestamptz) to authenticated;
grant execute on function wos_cal_mark(uuid, text) to authenticated;
grant execute on function wos_cal_feed(text) to anon, authenticated;
grant execute on function wos_cal_sitter(text) to anon, authenticated;
