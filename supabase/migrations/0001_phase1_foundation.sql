-- Workman OS phase 1: family, people, responsibilities by MVSCL pillar, completions, moods.
-- RLS on every table. Members of a family read/write only their family's rows.

create extension if not exists pgcrypto;

create type pillar as enum ('mind','vitality','soul','character','legacy');
create type person_role as enum ('parent','teen','kid','little','guest','kitchen');
create type day_part as enum ('morning','afternoon','evening','weekly');
create type mood_level as enum ('rough','meh','okay','good','great');

create table families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- A person in the family. auth_user_id is set for people who sign in themselves
-- (parents, Leo, grandparents, and the kitchen iPad account).
create table people (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  slug text not null,
  display_name text not null,
  initials text not null,
  role person_role not null,
  birth_year int,
  pin_hash text,               -- bcrypt via pgcrypto crypt(); null = tap to enter (Rome)
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (family_id, slug)
);

create table responsibilities (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  title text not null,
  pillar pillar not null,
  part day_part not null,
  weekday smallint,            -- 0=Sun..6=Sat for weekly items, null = daily
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table completions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  responsibility_id uuid not null references responsibilities(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  on_date date not null,
  done_by uuid references people(id),   -- who tapped it (kitchen acting-as)
  created_at timestamptz not null default now(),
  unique (responsibility_id, on_date)
);

create table moods (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  on_date date not null,
  level mood_level not null,
  created_at timestamptz not null default now(),
  unique (person_id, on_date)
);

create index on responsibilities (family_id, person_id);
create index on completions (family_id, on_date);
create index on moods (family_id, on_date);

-- Helpers ---------------------------------------------------------------
create or replace function my_family_id() returns uuid
language sql stable security definer set search_path = public as $$
  select family_id from people where auth_user_id = auth.uid() limit 1
$$;

create or replace function my_role() returns person_role
language sql stable security definer set search_path = public as $$
  select role from people where auth_user_id = auth.uid() limit 1
$$;

create or replace function is_parent() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(my_role() = 'parent', false)
$$;

-- Verify a kid's PIN from the kitchen. Returns true when it matches (or no PIN is set).
create or replace function verify_pin(p_person uuid, p_pin text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from people
    where id = p_person and family_id = my_family_id()
      and (pin_hash is null or pin_hash = crypt(p_pin, pin_hash))
  )
$$;

-- Parents set PINs; the hash never leaves the database.
create or replace function set_pin(p_person uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_parent() then raise exception 'parents only'; end if;
  update people set pin_hash = case when p_pin is null then null else crypt(p_pin, gen_salt('bf')) end
  where id = p_person and family_id = my_family_id();
end $$;

revoke all on function set_pin(uuid, text) from public, anon;
revoke all on function verify_pin(uuid, text) from public, anon;
grant execute on function set_pin(uuid, text) to authenticated;
grant execute on function verify_pin(uuid, text) to authenticated;

-- RLS -------------------------------------------------------------------
alter table families enable row level security;
alter table people enable row level security;
alter table responsibilities enable row level security;
alter table completions enable row level security;
alter table moods enable row level security;

create policy fam_read on families for select to authenticated using (id = my_family_id());

-- pin_hash is hidden by a column grant below, so a plain select is safe.
create policy people_read on people for select to authenticated using (family_id = my_family_id());
create policy people_write on people for all to authenticated
  using (family_id = my_family_id() and is_parent())
  with check (family_id = my_family_id() and is_parent());
revoke select on people from authenticated, anon;
grant select (id, family_id, auth_user_id, slug, display_name, initials, role, birth_year,
  sort_order, active, created_at) on people to authenticated;

create policy resp_read on responsibilities for select to authenticated using (family_id = my_family_id());
create policy resp_write on responsibilities for all to authenticated
  using (family_id = my_family_id() and is_parent())
  with check (family_id = my_family_id() and is_parent());

create policy comp_read on completions for select to authenticated using (family_id = my_family_id());
create policy comp_insert on completions for insert to authenticated with check (family_id = my_family_id());
create policy comp_delete on completions for delete to authenticated using (family_id = my_family_id());

-- Mood: everyone in the family can log; only parents read others' history.
create policy mood_insert on moods for insert to authenticated with check (family_id = my_family_id());
create policy mood_update on moods for update to authenticated using (family_id = my_family_id());
create policy mood_read on moods for select to authenticated using (
  family_id = my_family_id()
  and (is_parent() or person_id in (select id from people where auth_user_id = auth.uid()))
);

-- Which people have a PIN (without exposing the hash).
create or replace function people_with_pin() returns table (id uuid)
language sql stable security definer set search_path = public as $$
  select id from people where family_id = my_family_id() and pin_hash is not null
$$;

-- Log today's mood (Denver day) for someone in my family; one per person per day.
create or replace function log_mood(p_person uuid, p_level mood_level) returns void
language sql security definer set search_path = public as $$
  insert into moods (family_id, person_id, on_date, level)
  select family_id, id, (now() at time zone 'America/Denver')::date, p_level
  from people where id = p_person and family_id = my_family_id()
  on conflict (person_id, on_date) do update set level = excluded.level, created_at = now()
$$;

revoke all on function people_with_pin() from public, anon;
revoke all on function log_mood(uuid, mood_level) from public, anon;
grant execute on function people_with_pin() to authenticated;
grant execute on function log_mood(uuid, mood_level) to authenticated;
