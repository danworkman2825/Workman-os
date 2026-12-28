-- Draft day can hand out house jobs that are off everyone's list: starting the lineup puts them back.
-- Same function as before except for the update of wos_responsibilities. No rows change here.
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

  update wos_responsibilities r set person_id = m.person, since = p_starts, active = true, removed_at = null
  from (select (x->>'id')::uuid as id, (x->>'person')::uuid as person from jsonb_array_elements(coalesce(p_moves, '[]')) x) m
  where r.id = m.id and r.family_id = fam and r.house and (not r.active or r.person_id <> m.person);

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
