-- Workman OS: gigs, money ledger (Spend / Save / Tithing), goals (family + personal), events.

create type wos_gig_status as enum ('open','claimed','done','paid');
create type wos_bucket as enum ('spend','save','tithing');

create table wos_goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid references wos_people(id) on delete cascade,   -- null = shared family goal
  title text not null,
  detail text,
  pillar wos_pillar,
  target_cents int,            -- money goals
  saved_cents int not null default 0,
  target_count int,            -- skill goals, e.g. juggle 50
  best_count int,
  due_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table wos_gigs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  title text not null,
  pay_cents int not null check (pay_cents >= 0),
  pillar wos_pillar not null default 'legacy',
  for_person uuid references wos_people(id) on delete set null,  -- null = anyone
  goal_id uuid references wos_goals(id) on delete set null,      -- pays into this goal instead of the kid's split
  due_label text,
  status wos_gig_status not null default 'open',
  claimed_by uuid references wos_people(id) on delete set null,
  claimed_at timestamptz,
  done_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table wos_ledger (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  bucket wos_bucket not null,
  amount_cents int not null,     -- positive = earned/added, negative = spent
  note text not null,
  gig_id uuid references wos_gigs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table wos_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  title text not null,
  detail text,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Weekly note for the kitchen (Come, Follow Me), one row per family per week.
create table wos_weekly_notes (
  family_id uuid not null references wos_families(id) on delete cascade,
  week_of date not null,
  heading text not null,
  body text,
  primary key (family_id, week_of)
);

create index on wos_gigs (family_id, status);
create index on wos_ledger (family_id, person_id);
create index on wos_events (family_id, starts_at);

alter table wos_goals enable row level security;
alter table wos_gigs enable row level security;
alter table wos_ledger enable row level security;
alter table wos_events enable row level security;
alter table wos_weekly_notes enable row level security;

-- Everyone in the family can read goals, gigs, events and the weekly note. Parents write them.
create policy goals_read on wos_goals for select to authenticated using (family_id = wos_my_family_id());
create policy goals_write on wos_goals for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());
create policy gigs_read on wos_gigs for select to authenticated using (family_id = wos_my_family_id());
create policy gigs_write on wos_gigs for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());
create policy events_read on wos_events for select to authenticated using (family_id = wos_my_family_id());
create policy events_write on wos_events for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());
create policy notes_read on wos_weekly_notes for select to authenticated using (family_id = wos_my_family_id());
create policy notes_write on wos_weekly_notes for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());

-- Money history: parents see all, people see their own. Only parents add entries (payday).
create policy ledger_read on wos_ledger for select to authenticated using (
  family_id = wos_my_family_id()
  and (wos_is_parent() or person_id in (select id from wos_people where auth_user_id = auth.uid())));
create policy ledger_write on wos_ledger for insert to authenticated
  with check (family_id = wos_my_family_id() and wos_is_parent());

-- Balances by bucket for anyone in my family (shown on a kid's screen after their PIN on the kitchen iPad).
create or replace function wos_balances() returns table (person_id uuid, bucket wos_bucket, cents bigint)
language sql stable security definer set search_path = public as $$
  select person_id, bucket, sum(amount_cents) from wos_ledger
  where family_id = wos_my_family_id() group by person_id, bucket
$$;

-- A kid claims an open gig, or marks their claimed gig done. Kitchen and phones both use this.
create or replace function wos_gig_step(p_gig uuid, p_person uuid, p_step text) returns void
language plpgsql security definer set search_path = public as $$
declare g wos_gigs;
begin
  select * into g from wos_gigs where id = p_gig and family_id = wos_my_family_id() for update;
  if not found then raise exception 'gig not found'; end if;
  if not exists (select 1 from wos_people where id = p_person and family_id = g.family_id) then raise exception 'not in family'; end if;
  if p_step = 'claim' then
    if g.status <> 'open' or (g.for_person is not null and g.for_person <> p_person) then raise exception 'not available'; end if;
    update wos_gigs set status = 'claimed', claimed_by = p_person, claimed_at = now() where id = p_gig;
  elsif p_step = 'done' then
    if g.status <> 'claimed' or g.claimed_by <> p_person then raise exception 'not yours'; end if;
    update wos_gigs set status = 'done', done_at = now() where id = p_gig;
  elsif p_step = 'release' then
    if g.status <> 'claimed' or g.claimed_by <> p_person then raise exception 'not yours'; end if;
    update wos_gigs set status = 'open', claimed_by = null, claimed_at = null where id = p_gig;
  else raise exception 'bad step';
  end if;
end $$;

-- Parent approves a finished gig: pays the kid with the Spend / Save / Tithing split, or into the gig's goal.
create or replace function wos_pay_gig(p_gig uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g wos_gigs; tithe int; save int;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  select * into g from wos_gigs where id = p_gig and family_id = wos_my_family_id() for update;
  if not found or g.status <> 'done' then raise exception 'not ready to pay'; end if;
  if g.goal_id is not null then
    update wos_goals set saved_cents = saved_cents + g.pay_cents where id = g.goal_id;
  else
    tithe := round(g.pay_cents * 0.10);
    save := round(g.pay_cents * 0.50);
    insert into wos_ledger (family_id, person_id, bucket, amount_cents, note, gig_id) values
      (g.family_id, g.claimed_by, 'tithing', tithe, g.title, g.id),
      (g.family_id, g.claimed_by, 'save', save, g.title, g.id),
      (g.family_id, g.claimed_by, 'spend', g.pay_cents - tithe - save, g.title, g.id);
  end if;
  update wos_gigs set status = 'paid', paid_at = now() where id = p_gig;
end $$;

revoke all on function wos_balances() from public, anon;
revoke all on function wos_gig_step(uuid, uuid, text) from public, anon;
revoke all on function wos_pay_gig(uuid) from public, anon;
grant execute on function wos_balances() to authenticated;
grant execute on function wos_gig_step(uuid, uuid, text) to authenticated;
grant execute on function wos_pay_gig(uuid) to authenticated;
