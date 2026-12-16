-- Homework: part of the school-age kids' evening responsibilities on school days (Mind pillar).
-- A kid lists what they have and checks it off, or taps "No homework today". Parents can mark it checked.

create table wos_homework (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  on_date date not null,                 -- the day it was written down
  subject text not null,
  detail text,
  due_on date,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on wos_homework (family_id, person_id, done, on_date);

create table wos_homework_days (
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  on_date date not null,
  no_homework boolean not null default false,
  checked_by uuid references wos_people(id) on delete set null,
  checked_at timestamptz,
  primary key (person_id, on_date)
);

alter table wos_homework enable row level security;
alter table wos_homework_days enable row level security;

-- Everyone in the family can see homework. The kid (on their phone, or after their PIN on the
-- kitchen iPad, which the app checks) and parents can write it.
create policy hw_read on wos_homework for select to authenticated using (family_id = wos_my_family_id());
create policy hw_write on wos_homework for all to authenticated
  using (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()));
create policy hwd_read on wos_homework_days for select to authenticated using (family_id = wos_my_family_id());
create policy hwd_write on wos_homework_days for all to authenticated
  using (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()));
-- Only the parents' "checked it" goes through the function below.
revoke update on wos_homework_days from authenticated;
grant update (family_id, person_id, on_date, no_homework) on wos_homework_days to authenticated;
revoke insert on wos_homework_days from authenticated;
grant insert (family_id, person_id, on_date, no_homework) on wos_homework_days to authenticated;

create or replace function wos_homework_check(p_person uuid, p_date date, p_checked boolean) returns void
language plpgsql security definer set search_path = public as $$
declare fam uuid := wos_my_family_id();
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  if not exists (select 1 from wos_people where id = p_person and family_id = fam) then raise exception 'not in family'; end if;
  insert into wos_homework_days (family_id, person_id, on_date, checked_by, checked_at)
  values (fam, p_person, p_date, case when p_checked then wos_my_person_id() end, case when p_checked then now() end)
  on conflict (person_id, on_date) do update
    set checked_by = excluded.checked_by, checked_at = excluded.checked_at;
end $$;
revoke all on function wos_homework_check(uuid, date, boolean) from public, anon;
grant execute on function wos_homework_check(uuid, date, boolean) to authenticated;
