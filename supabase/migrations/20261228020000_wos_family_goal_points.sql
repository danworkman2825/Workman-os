-- Family goals (trips and other things we work toward) fill up with points, not dollars.
-- Only adds a column and extends one function. The old dollar columns stay but family goals no longer read them.

-- Points a parent put in by hand: a head start on a new goal, or a bonus along the way.
alter table wos_goals add column if not exists bonus_points int not null default 0;

-- Points toward each active points goal since it started: 1 per job checked off, plus points from gigs and parents.
-- A personal goal counts that person's points. A family goal (no person) counts everyone's.
create or replace function wos_goal_points() returns table (goal_id uuid, person_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.person_id, greatest(0,
    g.bonus_points
    + (select count(*) from wos_completions c
       where c.family_id = g.family_id and (g.person_id is null or c.person_id = g.person_id) and c.on_date >= g.started_on)
    + coalesce((select sum(p.delta) from wos_points p
       where p.family_id = g.family_id and (g.person_id is null or p.person_id = g.person_id)
         and p.delta > 0 and p.created_at >= (g.started_on::timestamp at time zone 'America/Denver')), 0))
  from wos_goals g
  where g.family_id = wos_my_family_id() and g.active and g.target_points is not null
$$;
