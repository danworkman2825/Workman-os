-- MVSCL: daily habits per pillar, weekly check-ins (ratings + optional private notes).

create table wos_habits (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  pillar wos_pillar not null,
  title text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table wos_habit_logs (
  habit_id uuid not null references wos_habits(id) on delete cascade,
  family_id uuid not null references wos_families(id) on delete cascade,
  on_date date not null,
  primary key (habit_id, on_date)
);

create table wos_checkins (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  week_of date not null,
  focus_pillar wos_pillar,
  focus_text text,
  created_at timestamptz not null default now(),
  unique (person_id, week_of)
);

-- 1 = needs love, 2 = steady, 3 = strong. Parents always see ratings.
create table wos_checkin_ratings (
  checkin_id uuid not null references wos_checkins(id) on delete cascade,
  family_id uuid not null references wos_families(id) on delete cascade,
  pillar wos_pillar not null,
  rating smallint not null check (rating between 1 and 3),
  primary key (checkin_id, pillar)
);

-- Written answers. A private answer is seen only by the person who wrote it.
create table wos_checkin_notes (
  checkin_id uuid not null references wos_checkins(id) on delete cascade,
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  pillar wos_pillar not null,
  question text not null,
  answer text not null,
  private boolean not null default false,
  primary key (checkin_id, pillar)
);

alter table wos_habits enable row level security;
alter table wos_habit_logs enable row level security;
alter table wos_checkins enable row level security;
alter table wos_checkin_ratings enable row level security;
alter table wos_checkin_notes enable row level security;

create or replace function wos_my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from wos_people where auth_user_id = auth.uid() limit 1
$$;

-- Habits: you see and manage your own; parents see everyone's.
create policy habits_read on wos_habits for select to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));
create policy habits_write on wos_habits for all to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));
create policy hlogs_read on wos_habit_logs for select to authenticated
  using (family_id = wos_my_family_id() and habit_id in (select id from wos_habits));
create policy hlogs_write on wos_habit_logs for all to authenticated
  using (family_id = wos_my_family_id() and habit_id in (select id from wos_habits where person_id = wos_my_person_id()))
  with check (family_id = wos_my_family_id() and habit_id in (select id from wos_habits where person_id = wos_my_person_id()));

create policy checkins_read on wos_checkins for select to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));
create policy ratings_read on wos_checkin_ratings for select to authenticated
  using (family_id = wos_my_family_id() and checkin_id in (select id from wos_checkins));
create policy notes_read on wos_checkin_notes for select to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or (wos_is_parent() and not private)));

-- Save a weekly check-in for someone in my family (phones for themselves; kitchen after the kid's PIN,
-- which the app checks). Replaces that week's check-in.
create or replace function wos_save_checkin(p_person uuid, p_week date, p_ratings jsonb, p_notes jsonb,
  p_focus_pillar wos_pillar, p_focus_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fam uuid := wos_my_family_id(); cid uuid; r jsonb;
begin
  if not exists (select 1 from wos_people where id = p_person and family_id = fam) then raise exception 'not in family'; end if;
  if wos_my_person_id() is not null and wos_my_person_id() <> p_person and not wos_is_parent() and wos_my_role() <> 'kitchen'
    then raise exception 'not yours'; end if;
  insert into wos_checkins (family_id, person_id, week_of, focus_pillar, focus_text)
  values (fam, p_person, p_week, p_focus_pillar, p_focus_text)
  on conflict (person_id, week_of) do update set focus_pillar = excluded.focus_pillar, focus_text = excluded.focus_text, created_at = now()
  returning id into cid;
  delete from wos_checkin_ratings where checkin_id = cid;
  delete from wos_checkin_notes where checkin_id = cid;
  for r in select * from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) loop
    insert into wos_checkin_ratings (checkin_id, family_id, pillar, rating)
    values (cid, fam, (r->>'pillar')::wos_pillar, (r->>'rating')::smallint);
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_notes, '[]'::jsonb)) loop
    if length(trim(r->>'answer')) > 0 then
      insert into wos_checkin_notes (checkin_id, family_id, person_id, pillar, question, answer, private)
      values (cid, fam, p_person, (r->>'pillar')::wos_pillar, r->>'question', r->>'answer', coalesce((r->>'private')::boolean, false));
    end if;
  end loop;
  return cid;
end $$;

-- Which family members have checked in for a week (no content), for the kitchen and the huddle.
create or replace function wos_checkin_status(p_week date) returns table (person_id uuid)
language sql stable security definer set search_path = public as $$
  select person_id from wos_checkins where family_id = wos_my_family_id() and week_of = p_week
$$;

-- Parents' wellbeing view: daily moods for the last N days.
create or replace function wos_mood_history(p_days int) returns table (person_id uuid, on_date date, level wos_mood_level)
language sql stable security definer set search_path = public as $$
  select person_id, on_date, level from wos_moods
  where family_id = wos_my_family_id() and wos_is_parent()
    and on_date >= (now() at time zone 'America/Denver')::date - p_days
$$;

revoke all on function wos_my_person_id() from public, anon;
revoke all on function wos_save_checkin(uuid, date, jsonb, jsonb, wos_pillar, text) from public, anon;
revoke all on function wos_checkin_status(date) from public, anon;
revoke all on function wos_mood_history(int) from public, anon;
grant execute on function wos_my_person_id() to authenticated;
grant execute on function wos_save_checkin(uuid, date, jsonb, jsonb, wos_pillar, text) to authenticated;
grant execute on function wos_checkin_status(date) to authenticated;
grant execute on function wos_mood_history(int) to authenticated;
