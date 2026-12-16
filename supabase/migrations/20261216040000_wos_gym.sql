-- Workman OS gym: Dad and Mom's lifting + Hyrox training.
-- The program itself is authored in code (src/lib/gym/program.ts); the database stores each
-- person's settings, every session they start, and every set they log.
-- Vitality pillar: a finished session counts toward Vitality for the week.

create table wos_gym_profiles (
  person_id uuid primary key references wos_people(id) on delete cascade,
  family_id uuid not null references wos_families(id) on delete cascade,
  sex text not null default 'm' check (sex in ('m','f')),
  division text not null default 'open' check (division in ('open','pro','doubles')),
  start_on date not null default current_date,      -- week 1 of the program
  race_on date,                                       -- null = rolling 4-week blocks
  race_name text,
  five_k_s int check (five_k_s between 600 and 4800), -- recent 5k time, sets run paces
  tm jsonb not null default '{}'::jsonb,              -- training maxes in lb: {"squat":315,...}
  updated_at timestamptz not null default now()
);

create table wos_gym_sessions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  on_date date not null,
  plan_key text,                    -- e.g. "w3-mon"; null = own workout
  title text not null,
  kind text not null default 'strength' check (kind in ('strength','engine','hybrid','sim','recover','own')),
  items jsonb not null default '[]'::jsonb, -- the exercises and targets for this session, frozen when it starts
  status text not null default 'active' check (status in ('active','done')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  feel smallint check (feel between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);

create table wos_gym_sets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  session_id uuid not null references wos_gym_sessions(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  exercise_key text not null,
  ex_order smallint not null,
  set_no smallint not null,
  weight numeric(6,1),              -- lb
  reps smallint,
  meters int,
  seconds int,
  rpe numeric(3,1),
  is_pr boolean not null default false,
  logged_at timestamptz not null default now(),
  unique (session_id, ex_order, set_no)
);

create index on wos_gym_sessions (family_id, person_id, on_date desc);
create index on wos_gym_sets (person_id, exercise_key, logged_at desc);
create index on wos_gym_sets (session_id);

alter table wos_gym_profiles enable row level security;
alter table wos_gym_sessions enable row level security;
alter table wos_gym_sets enable row level security;

-- The person signed in on their own phone (null for the kitchen iPad).
create or replace function wos_my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from wos_people where auth_user_id = auth.uid() and role <> 'kitchen' limit 1
$$;
revoke all on function wos_my_person_id() from public, anon;
grant execute on function wos_my_person_id() to authenticated;

-- Everyone in the family can see training (training partners, Vitality on the board).
-- Only the person themselves, or a parent, writes it. The kitchen account never writes.
create policy gym_prof_read on wos_gym_profiles for select to authenticated using (family_id = wos_my_family_id());
create policy gym_prof_write on wos_gym_profiles for all to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));

create policy gym_sess_read on wos_gym_sessions for select to authenticated using (family_id = wos_my_family_id());
create policy gym_sess_write on wos_gym_sessions for all to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));

create policy gym_sets_read on wos_gym_sets for select to authenticated using (family_id = wos_my_family_id());
create policy gym_sets_write on wos_gym_sets for all to authenticated
  using (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (person_id = wos_my_person_id() or wos_is_parent()));
