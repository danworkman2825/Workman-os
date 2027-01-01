-- Each job can be worth its own points. Existing jobs stay at 1, so nothing already counted changes
-- until a parent sets a different value. Completions still only record that the job was done;
-- goal points use the job's current points for every completion since the goal started.
-- Additive only: no rows are rewritten except to fill the new default, and nothing is dropped.

alter table wos_responsibilities add column if not exists points integer not null default 1;

alter table wos_responsibilities drop constraint if exists wos_responsibilities_points_ok;
alter table wos_responsibilities add constraint wos_responsibilities_points_ok
  check (points >= 0 and points <= 100);

-- Same function as 20261228020000_wos_family_goal_points.sql, except job completions add the job's
-- points instead of 1. Gig and parent points are unchanged.
create or replace function wos_goal_points() returns table (goal_id uuid, person_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.person_id, greatest(0,
    g.bonus_points
    + coalesce((select sum(r.points) from wos_completions c
       join wos_responsibilities r on r.id = c.responsibility_id
       where c.family_id = g.family_id and (g.person_id is null or c.person_id = g.person_id) and c.on_date >= g.started_on), 0)
    + coalesce((select sum(p.delta) from wos_points p
       where p.family_id = g.family_id and (g.person_id is null or p.person_id = g.person_id)
         and p.delta > 0 and p.created_at >= (g.started_on::timestamp at time zone 'America/Denver')), 0))
  from wos_goals g
  where g.family_id = wos_my_family_id() and g.active and g.target_points is not null
$$;
