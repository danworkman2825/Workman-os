-- Dino Valley: a little kid who finishes every job for the day hatches one dinosaur.
-- One row per kid per day. There is no update or delete policy: a hatched dinosaur stays.
create table if not exists wos_hatches (
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  on_date date not null,
  dino text not null,
  created_at timestamptz not null default now(),
  primary key (person_id, on_date)
);

alter table wos_hatches enable row level security;
create policy hatch_read on wos_hatches for select to authenticated using (family_id = wos_my_family_id());
create policy hatch_insert on wos_hatches for insert to authenticated with check (family_id = wos_my_family_id());
