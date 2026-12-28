-- Kids' gym: workouts parents build or change, and the YouTube video for each move.
-- Only adds: two new tables and one new column. Nothing already saved is changed or removed.

-- A workout a parent built (slot is null), or a parent's version of one from the 12-week plan (slot set).
create table if not exists wos_workouts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  focus text not null default '' check (char_length(focus) <= 160),
  minutes int not null check (minutes between 1 and 180),
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array' and pg_column_size(blocks) < 60000),
  days smallint[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),  -- 0=Sun..6=Sat; empty = any day
  start_on date not null,             -- first day it shows up
  program_key text,                   -- which plan it changes
  slot text,                          -- which workout in that plan ('a', 'b', 'daily')
  from_week int,
  to_week int,                        -- null = every week from from_week on
  archived_at timestamptz,            -- put away, never deleted
  created_by uuid references wos_people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((slot is null) = (program_key is null) and (slot is null) = (from_week is null))
);
create index if not exists wos_workouts_person on wos_workouts (family_id, person_id);

-- One video per move, shared by every workout that has the move.
create table if not exists wos_move_videos (
  family_id uuid not null references wos_families(id) on delete cascade,
  move_key text not null check (char_length(move_key) between 1 and 80),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text check (char_length(title) <= 200),
  start_s int check (start_s >= 0),
  end_s int check (end_s > coalesce(start_s, 0)),
  removed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (family_id, move_key)
);

-- The workout's name at the time, for ones that aren't in the plan (a kid's own workout).
alter table wos_training_logs add column if not exists title text check (char_length(title) <= 80);

alter table wos_workouts enable row level security;
alter table wos_move_videos enable row level security;

create policy workouts_read on wos_workouts for select to authenticated using (family_id = wos_my_family_id());
create policy workouts_insert on wos_workouts for insert to authenticated
  with check (family_id = wos_my_family_id() and wos_is_parent()
    and person_id in (select id from wos_people where family_id = wos_my_family_id()));
create policy workouts_update on wos_workouts for update to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent()
    and person_id in (select id from wos_people where family_id = wos_my_family_id()));

create policy move_videos_read on wos_move_videos for select to authenticated using (family_id = wos_my_family_id());
create policy move_videos_insert on wos_move_videos for insert to authenticated
  with check (family_id = wos_my_family_id() and wos_is_parent());
create policy move_videos_update on wos_move_videos for update to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());
