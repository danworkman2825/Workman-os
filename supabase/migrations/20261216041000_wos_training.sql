-- Workman OS: kids' athletic training.
-- Programs (the sessions themselves) are authored in code: src/lib/training/programs/*.
-- The database stores who is on which program, what they finished, and their test marks.

create table wos_training_plans (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  program_key text not null,
  started_on date not null,                 -- Monday of week 1
  days smallint[] not null default '{}',    -- planned weekdays, 0=Sun..6=Sat
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index wos_training_plans_one_active on wos_training_plans (person_id) where active;

create table wos_training_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  plan_id uuid not null references wos_training_plans(id) on delete cascade,
  session_key text not null,
  on_date date not null,
  effort smallint check (effort between 1 and 10),     -- RPE 1-10 (kids' 1-5 scale is stored doubled)
  body text check (body in ('fresh','good','sore','pain')),
  minutes int check (minutes between 0 and 300),
  note text check (char_length(note) <= 500),
  done_by uuid references wos_people(id),
  created_at timestamptz not null default now(),
  unique (plan_id, session_key)
);

create table wos_training_marks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  metric_key text not null,
  value numeric not null check (value >= 0 and value < 100000),
  on_date date not null,
  session_key text,
  created_at timestamptz not null default now()
);

create index on wos_training_logs (family_id, person_id, on_date);
create index on wos_training_marks (family_id, person_id, metric_key);

alter table wos_training_plans enable row level security;
alter table wos_training_logs enable row level security;
alter table wos_training_marks enable row level security;

-- Plans: the family reads; parents assign, move and pause them.
create policy training_plans_read on wos_training_plans for select to authenticated using (family_id = wos_my_family_id());
create policy training_plans_write on wos_training_plans for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());

-- Logs and marks: anyone in the family can write (the kitchen iPad logs for a kid after their PIN; the app checks the PIN).
create policy training_logs_read on wos_training_logs for select to authenticated using (family_id = wos_my_family_id());
create policy training_logs_insert on wos_training_logs for insert to authenticated with check (
  family_id = wos_my_family_id()
  and person_id in (select id from wos_people where family_id = wos_my_family_id())
  and plan_id in (select id from wos_training_plans where family_id = wos_my_family_id()));
create policy training_logs_update on wos_training_logs for update to authenticated
  using (family_id = wos_my_family_id()) with check (family_id = wos_my_family_id());
create policy training_logs_delete on wos_training_logs for delete to authenticated using (family_id = wos_my_family_id());

create policy training_marks_read on wos_training_marks for select to authenticated using (family_id = wos_my_family_id());
create policy training_marks_insert on wos_training_marks for insert to authenticated with check (
  family_id = wos_my_family_id()
  and person_id in (select id from wos_people where family_id = wos_my_family_id()));
create policy training_marks_delete on wos_training_marks for delete to authenticated using (family_id = wos_my_family_id());

-- Starting plans for the Workman kids. The younger kids start this week (Mon Dec 14, 2026);
-- Leo's 12-week track build starts Mon Dec 21 so week 10 lands on the late-February team start.
insert into wos_training_plans (family_id, person_id, program_key, started_on, days)
select p.family_id, p.id, v.program_key, v.started_on, v.days
from wos_people p
join (values
  ('leo',    'leo-track-2027',  date '2026-12-21', array[1,2,4,6]::smallint[]),
  ('rocky',  'rocky-all-sport', date '2026-12-14', array[1,3,5]::smallint[]),
  ('goldie', 'goldie-tumble',   date '2026-12-14', array[2,4,6]::smallint[]),
  ('rome',   'rome-play-lab',   date '2026-12-14', array[1,3,5]::smallint[])
) as v(slug, program_key, started_on, days) on v.slug = p.slug
where p.role <> 'kitchen'
on conflict do nothing;
