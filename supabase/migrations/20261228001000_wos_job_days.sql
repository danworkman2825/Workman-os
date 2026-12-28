-- Jobs on set days (like Mon/Wed/Fri), and removed jobs that can come back.
-- Only adds columns and fills in days; nothing is removed. The old weekday column stays but is no longer read.
alter table wos_responsibilities add column if not exists days smallint[];      -- 0=Sun..6=Sat; null = every day (or once a week for part 'weekly')
alter table wos_responsibilities add column if not exists since date;           -- first day it counts with this setup, for streaks
alter table wos_responsibilities add column if not exists removed_at timestamptz;

update wos_responsibilities set days = array[weekday] where weekday is not null and days is null;

alter table wos_responsibilities drop constraint if exists wos_responsibilities_days_ok;
alter table wos_responsibilities add constraint wos_responsibilities_days_ok
  check (days is null or (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]));

-- Points stay with the kid who did the job, even if the job is later given to someone else.
create or replace function wos_goal_points() returns table (goal_id uuid, person_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.person_id,
    (select count(*) from wos_completions c
       where c.person_id = g.person_id and c.on_date >= g.started_on)
    + coalesce((select sum(p.delta) from wos_points p
       where p.person_id = g.person_id and p.delta > 0 and p.created_at >= g.started_on), 0)
  from wos_goals g
  where g.family_id = wos_my_family_id() and g.active and g.person_id is not null and g.target_points is not null
$$;

-- Sitter page: same as before, plus each job's days.
create or replace function wos_cal_sitter(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when l.family_id is null then null else jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'initials', p.initials, 'role', p.role) order by p.sort_order), '[]')
               from wos_people p where p.family_id = l.family_id and p.active and p.role <> 'kitchen'),
    'routines', (select coalesce(jsonb_agg(jsonb_build_object('person_id', r.person_id, 'title', r.title, 'part', r.part, 'weekday', r.weekday, 'days', r.days) order by r.sort_order), '[]')
               from wos_responsibilities r where r.family_id = l.family_id and r.active and r.part <> 'weekly')
  ) end
  from wos_cal_links l where l.token = p_token and l.kind = 'sitter' and length(p_token) >= 32
$$;
