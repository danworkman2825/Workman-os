-- Draft day: the family hands out the shared house jobs together, and gigs can post themselves again.
-- Only adds columns, one trigger and one function. Nothing is removed and no job changes hands here.

alter table wos_responsibilities add column if not exists house boolean not null default false; -- comes up in the draft
update wos_responsibilities set house = true where pillar = 'legacy' and not house;             -- today's shared jobs

alter table wos_families add column if not exists last_draft_on date;
alter table wos_families add column if not exists next_draft_on date;  -- when to show "time to draft again"

alter table wos_gigs add column if not exists repeats boolean not null default false;

-- A repeating gig opens again by itself once it's paid.
create or replace function wos_gig_again() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into wos_gigs (family_id, title, pay_cents, points, pillar, for_person, goal_id, due_label, repeats)
  values (new.family_id, new.title, new.pay_cents, new.points, new.pillar, new.for_person, new.goal_id, new.due_label, true);
  return null;
end $$;
revoke all on function wos_gig_again() from public, anon, authenticated;

drop trigger if exists wos_gig_again on wos_gigs;
create trigger wos_gig_again after update of status on wos_gigs
  for each row when (new.repeats and new.status = 'paid' and old.status <> 'paid') execute function wos_gig_again();

-- Saves a finished draft in one go: all of it or none of it. The kitchen iPad isn't a parent account,
-- so anyone who isn't signed in as a parent needs a parent's PIN. A parent with no PIN set can't be used.
--   p_moves [{id, person}]   p_new [{title, person, part, days}]   p_gigs [{title, cents, points, person, repeats}]
create or replace function wos_save_draft(
  p_parent uuid, p_pin text, p_is_draft boolean, p_starts date, p_next date, p_moves jsonb, p_new jsonb, p_gigs jsonb
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  fam uuid := wos_my_family_id();
  today date := (now() at time zone 'America/Denver')::date;
begin
  if fam is null then raise exception 'not in a family'; end if;
  if not wos_is_parent() and not exists (
    select 1 from wos_people
    where id = p_parent and family_id = fam and active and role = 'parent'
      and pin_hash is not null and pin_hash = crypt(coalesce(p_pin, ''), pin_hash)
  ) then raise exception 'wrong pin'; end if;
  if p_starts is null or p_starts not between today and today + 7 then raise exception 'bad start'; end if;

  if exists (
    select 1 from (
      select x->>'person' as person from jsonb_array_elements(coalesce(p_moves, '[]')) x
      union all select x->>'person' from jsonb_array_elements(coalesce(p_new, '[]')) x
      union all select x->>'person' from jsonb_array_elements(coalesce(p_gigs, '[]')) x where x->>'person' is not null
    ) who
    where not exists (
      select 1 from wos_people p
      where p.id::text = who.person and p.family_id = fam and p.active and p.role in ('teen', 'kid', 'little'))
  ) then raise exception 'not a kid in this family'; end if;

  update wos_responsibilities r set person_id = m.person, since = p_starts
  from (select (x->>'id')::uuid as id, (x->>'person')::uuid as person from jsonb_array_elements(coalesce(p_moves, '[]')) x) m
  where r.id = m.id and r.family_id = fam and r.active and r.house and r.person_id <> m.person;

  insert into wos_responsibilities (family_id, person_id, title, pillar, part, days, since, sort_order, house)
  select fam, (x->>'person')::uuid, left(x->>'title', 80), 'legacy', (x->>'part')::wos_day_part,
    case when jsonb_typeof(x->'days') = 'array' then array(select d::smallint from jsonb_array_elements_text(x->'days') d) end,
    p_starts, 100, true
  from jsonb_array_elements(coalesce(p_new, '[]')) x;

  insert into wos_gigs (family_id, title, pay_cents, points, pillar, for_person, repeats)
  select fam, left(x->>'title', 80), (x->>'cents')::int, (x->>'points')::int, 'legacy', (x->>'person')::uuid, (x->>'repeats')::boolean
  from jsonb_array_elements(coalesce(p_gigs, '[]')) x;

  if p_is_draft then
    update wos_families set last_draft_on = today, next_draft_on = p_next where id = fam;
  end if;
end $$;
revoke all on function wos_save_draft(uuid, text, boolean, date, date, jsonb, jsonb, jsonb) from public, anon;
grant execute on function wos_save_draft(uuid, text, boolean, date, date, jsonb, jsonb, jsonb) to authenticated;
