-- School: grades, missing work, attendance and trends, filled once a day by a parent's agent through the
-- connector (school_sync_snapshot). Works for any kid. Additive only: five new tables, one new family
-- setting, nothing existing is changed or removed.
-- Nothing here is ever deleted: work that's finished gets resolved_at, old terms get archived.

create table if not exists wos_school_classes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  campus_key text not null,              -- term + class, so a daily sync updates the same row
  term_name text not null,
  term_start date,
  term_end date,
  course_name text not null,
  teacher text,
  period text,
  letter_grade text,
  percent numeric(6,2),
  last_synced_at timestamptz not null default now(),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (person_id, campus_key)
);

create table if not exists wos_school_assignments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  class_id uuid not null references wos_school_classes(id) on delete cascade,
  campus_key text not null,
  name text not null,
  due_on date,
  status text not null check (status in ('missing','late','turned_in','graded','upcoming')),
  score numeric(8,2),
  points_possible numeric(8,2),
  first_seen_at timestamptz not null default now(),
  resolved_at timestamptz,               -- when a sync showed it was no longer open
  kid_says_done boolean not null default false,
  points_given int not null default 0,   -- app points already paid for clearing it, so it never pays twice
  archived boolean not null default false,
  unique (person_id, campus_key)
);
create index if not exists wos_school_assignments_class on wos_school_assignments (class_id);

create table if not exists wos_school_attendance (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  campus_key text not null,
  on_date date not null,
  period text,
  course text,
  kind text not null check (kind in ('absent','tardy')),
  excused text not null default 'unknown' check (excused in ('true','false','unknown')),
  note text,
  created_at timestamptz not null default now(),
  unique (person_id, campus_key)
);

create table if not exists wos_school_grade_history (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  class_id uuid not null references wos_school_classes(id) on delete cascade,
  on_date date not null,
  percent numeric(6,2),
  letter text,
  unique (class_id, on_date)
);

create table if not exists wos_school_sync (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  synced_at timestamptz not null default now(),
  source text not null default 'infinite_campus',
  summary text,
  status text not null default 'ok' check (status in ('ok','partial','failed')),
  note text
);
create index if not exists wos_school_sync_person on wos_school_sync (person_id, synced_at desc);

create index if not exists wos_school_classes_family on wos_school_classes (family_id);
create index if not exists wos_school_assignments_family on wos_school_assignments (family_id);
create index if not exists wos_school_attendance_family on wos_school_attendance (family_id);
create index if not exists wos_school_history_family on wos_school_grade_history (family_id);
create index if not exists wos_school_sync_family on wos_school_sync (family_id);

-- Points for each missing assignment the school confirms is cleared. 0 = off.
alter table wos_families add column if not exists school_points integer not null default 0;
alter table wos_families drop constraint if exists wos_families_school_points_ok;
alter table wos_families add constraint wos_families_school_points_ok check (school_points between 0 and 100);

-- Whose grades this sign-in may see: parents see everyone's, a kid sees their own. The kitchen iPad only
-- shows kids who have no sign-in of their own, so a teen's grades stay on their own phone.
create or replace function wos_school_people() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from wos_people p
  where p.family_id = wos_my_family_id()
    and (wos_is_parent() or p.auth_user_id = auth.uid()
      or (wos_agent_is_kitchen() and p.auth_user_id is null))
$$;
revoke all on function wos_school_people() from public, anon;
grant execute on function wos_school_people() to authenticated;

alter table wos_school_classes enable row level security;
alter table wos_school_assignments enable row level security;
alter table wos_school_attendance enable row level security;
alter table wos_school_grade_history enable row level security;
alter table wos_school_sync enable row level security;

drop policy if exists school_class_read on wos_school_classes;
create policy school_class_read on wos_school_classes for select to authenticated
  using (family_id = wos_my_family_id() and person_id in (select wos_school_people()));
drop policy if exists school_work_read on wos_school_assignments;
create policy school_work_read on wos_school_assignments for select to authenticated
  using (family_id = wos_my_family_id() and person_id in (select wos_school_people()));
drop policy if exists school_hist_read on wos_school_grade_history;
create policy school_hist_read on wos_school_grade_history for select to authenticated
  using (family_id = wos_my_family_id() and person_id in (select wos_school_people()));
-- Attendance and the sync log are for parents.
drop policy if exists school_att_read on wos_school_attendance;
create policy school_att_read on wos_school_attendance for select to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent());
drop policy if exists school_sync_read on wos_school_sync;
create policy school_sync_read on wos_school_sync for select to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent());

-- Parents (and the agent signed in as one) write. Nobody can delete.
do $$
declare t text;
begin
  foreach t in array array['wos_school_classes','wos_school_assignments','wos_school_attendance','wos_school_grade_history','wos_school_sync'] loop
    execute format('drop policy if exists school_add on %I', t);
    execute format('create policy school_add on %I for insert to authenticated with check (family_id = wos_my_family_id() and wos_is_parent())', t);
    execute format('drop policy if exists school_edit on %I', t);
    execute format('create policy school_edit on %I for update to authenticated using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent())', t);
    execute format('revoke all on %I from anon', t);
    execute format('revoke delete, truncate on %I from authenticated', t);
    execute format('grant select, insert, update on %I to authenticated', t);
  end loop;
end $$;

-- "I turned it in". The only thing a kid can change here.
create or replace function wos_school_say_done(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update wos_school_assignments set kid_says_done = p_done
  where id = p_id and family_id = wos_my_family_id() and person_id in (select wos_school_people())
    and status in ('missing','upcoming') and resolved_at is null and not archived;
  if not found then raise exception 'not open'; end if;
end $$;
revoke all on function wos_school_say_done(uuid, boolean) from public, anon;
grant execute on function wos_school_say_done(uuid, boolean) to authenticated;

create or replace function wos_set_school_points(p_points int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  update wos_families set school_points = p_points where id = wos_my_family_id();
end $$;
revoke all on function wos_set_school_points(int) from public, anon;
grant execute on function wos_set_school_points(int) to authenticated;

-- Saves one day's sync, all or nothing. The app works out what changed (src/lib/school-sync.ts) and
-- sends the rows; this only writes them. Runs as the signed-in parent, so the policies above apply.
create or replace function wos_school_apply(p_person uuid, p jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare fam uuid := wos_my_family_id();
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  if not exists (select 1 from wos_people where id = p_person and family_id = fam) then raise exception 'not in family'; end if;

  insert into wos_school_classes as c (id, family_id, person_id, campus_key, term_name, term_start, term_end, course_name, teacher, period, letter_grade, percent, last_synced_at, archived)
  select r.id, fam, p_person, r.campus_key, r.term_name, r.term_start, r.term_end, r.course_name, r.teacher, r.period, r.letter_grade, r.percent, r.last_synced_at, r.archived
  from jsonb_to_recordset(coalesce(p->'classes','[]')) as r(id uuid, campus_key text, term_name text, term_start date, term_end date, course_name text, teacher text, period text, letter_grade text, percent numeric, last_synced_at timestamptz, archived boolean)
  on conflict (person_id, campus_key) do update set
    term_name = excluded.term_name, term_start = excluded.term_start, term_end = excluded.term_end, course_name = excluded.course_name,
    teacher = excluded.teacher, period = excluded.period, letter_grade = excluded.letter_grade, percent = excluded.percent,
    last_synced_at = excluded.last_synced_at, archived = excluded.archived;

  insert into wos_school_assignments as a (id, family_id, person_id, class_id, campus_key, name, due_on, status, score, points_possible, resolved_at, points_given, archived)
  select r.id, fam, p_person, r.class_id, r.campus_key, r.name, r.due_on, r.status, r.score, r.points_possible, r.resolved_at, r.points_given, false
  from jsonb_to_recordset(coalesce(p->'assignments','[]')) as r(id uuid, class_id uuid, campus_key text, name text, due_on date, status text, score numeric, points_possible numeric, resolved_at timestamptz, points_given int)
  on conflict (person_id, campus_key) do update set
    class_id = excluded.class_id, name = excluded.name, due_on = excluded.due_on, status = excluded.status, score = excluded.score,
    points_possible = excluded.points_possible, resolved_at = excluded.resolved_at, archived = false,
    points_given = greatest(a.points_given, excluded.points_given),
    -- Came back after it was closed: the kid hasn't said anything about this round yet.
    kid_says_done = a.kid_says_done and not (a.resolved_at is not null and excluded.resolved_at is null);

  -- A class from an old term takes its work with it.
  update wos_school_assignments a set archived = true
  where a.person_id = p_person and not a.archived
    and a.class_id in (select c.id from wos_school_classes c where c.person_id = p_person and c.archived);

  insert into wos_school_attendance (id, family_id, person_id, campus_key, on_date, period, course, kind, excused, note)
  select r.id, fam, p_person, r.campus_key, r.on_date, r.period, r.course, r.kind, r.excused, r.note
  from jsonb_to_recordset(coalesce(p->'attendance','[]')) as r(id uuid, campus_key text, on_date date, period text, course text, kind text, excused text, note text)
  on conflict (person_id, campus_key) do update set
    on_date = excluded.on_date, period = excluded.period, course = excluded.course, kind = excluded.kind, excused = excluded.excused, note = excluded.note;

  insert into wos_school_grade_history (family_id, person_id, class_id, on_date, percent, letter)
  select fam, p_person, r.class_id, r.on_date, r.percent, r.letter
  from jsonb_to_recordset(coalesce(p->'history','[]')) as r(class_id uuid, on_date date, percent numeric, letter text)
  on conflict (class_id, on_date) do update set percent = excluded.percent, letter = excluded.letter;

  insert into wos_points (family_id, person_id, delta, reason)
  select fam, p_person, r.delta, r.reason
  from jsonb_to_recordset(coalesce(p->'points','[]')) as r(delta int, reason text) where r.delta > 0;

  insert into wos_school_sync (family_id, person_id, synced_at, summary, status, note)
  values (fam, p_person, (p->'sync'->>'synced_at')::timestamptz, p->'sync'->>'summary', p->'sync'->>'status', p->'sync'->>'note');
end $$;
revoke all on function wos_school_apply(uuid, jsonb) from public, anon;
grant execute on function wos_school_apply(uuid, jsonb) to authenticated;
