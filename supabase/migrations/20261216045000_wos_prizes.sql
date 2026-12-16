-- Prize store: points come from gigs and from parents (finished goals, going above and beyond).
-- Kids ask for a prize; a parent says yes (points are spent) or not today.

alter table wos_gigs add column if not exists points int not null default 0 check (points >= 0);

create table wos_prizes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  title text not null,
  cost int not null check (cost > 0),
  for_person uuid references wos_people(id) on delete cascade, -- null = anyone
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table wos_points (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  delta int not null,
  reason text not null,
  gig_id uuid references wos_gigs(id) on delete set null,
  request_id uuid,
  created_at timestamptz not null default now()
);
create index on wos_points (family_id, person_id);

create table wos_prize_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  prize_id uuid not null references wos_prizes(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  status text not null default 'asked' check (status in ('asked','yes','not_today')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on wos_prize_requests (family_id, status);

alter table wos_prizes enable row level security;
alter table wos_points enable row level security;
alter table wos_prize_requests enable row level security;

create policy prizes_read on wos_prizes for select to authenticated using (family_id = wos_my_family_id());
create policy prizes_write on wos_prizes for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent())
  with check (family_id = wos_my_family_id() and wos_is_parent());
create policy points_read on wos_points for select to authenticated using (family_id = wos_my_family_id());
create policy points_parent_add on wos_points for insert to authenticated
  with check (family_id = wos_my_family_id() and wos_is_parent());
create policy requests_read on wos_prize_requests for select to authenticated using (family_id = wos_my_family_id());

-- Points per person, minus what's already asked for (so the same points can't be asked for twice).
create or replace function wos_points_balances() returns table (person_id uuid, points bigint, held bigint)
language sql stable security definer set search_path = public as $$
  select p.id,
    coalesce((select sum(delta) from wos_points x where x.person_id = p.id), 0),
    coalesce((select sum(z.cost) from wos_prize_requests r join wos_prizes z on z.id = r.prize_id where r.person_id = p.id and r.status = 'asked'), 0)
  from wos_people p where p.family_id = wos_my_family_id()
$$;

-- A kid asks for a prize (after their PIN on the kitchen iPad, or on their own phone).
create or replace function wos_ask_prize(p_prize uuid, p_person uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare z wos_prizes; bal bigint; held bigint; rid uuid;
begin
  select * into z from wos_prizes where id = p_prize and family_id = wos_my_family_id() and active;
  if not found then raise exception 'prize not found'; end if;
  if not exists (select 1 from wos_people where id = p_person and family_id = z.family_id) then raise exception 'not in family'; end if;
  if wos_my_person_id() is not null and wos_my_person_id() <> p_person and not wos_is_parent() then raise exception 'not yours'; end if;
  if z.for_person is not null and z.for_person <> p_person then raise exception 'not your prize'; end if;
  select b.points, b.held into bal, held from wos_points_balances() b where b.person_id = p_person;
  if bal - held < z.cost then raise exception 'not enough points'; end if;
  insert into wos_prize_requests (family_id, prize_id, person_id) values (z.family_id, z.id, p_person) returning id into rid;
  return rid;
end $$;

-- A parent answers: yes spends the points, not today releases them.
create or replace function wos_answer_prize(p_request uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r wos_prize_requests; z wos_prizes;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  select * into r from wos_prize_requests where id = p_request and family_id = wos_my_family_id() for update;
  if not found or r.status <> 'asked' then raise exception 'already answered'; end if;
  select * into z from wos_prizes where id = r.prize_id;
  if p_yes then
    insert into wos_points (family_id, person_id, delta, reason, request_id) values (r.family_id, r.person_id, -z.cost, z.title, r.id);
  end if;
  update wos_prize_requests set status = case when p_yes then 'yes' else 'not_today' end, decided_at = now() where id = r.id;
end $$;

-- Paying a gig now also pays its points.
create or replace function wos_pay_gig(p_gig uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g wos_gigs; tithe int; save int;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  select * into g from wos_gigs where id = p_gig and family_id = wos_my_family_id() for update;
  if not found or g.status <> 'done' then raise exception 'not ready to pay'; end if;
  if g.goal_id is not null then
    update wos_goals set saved_cents = saved_cents + g.pay_cents where id = g.goal_id;
  elsif g.pay_cents > 0 then
    tithe := round(g.pay_cents * 0.10);
    save := round(g.pay_cents * 0.50);
    insert into wos_ledger (family_id, person_id, bucket, amount_cents, note, gig_id) values
      (g.family_id, g.claimed_by, 'tithing', tithe, g.title, g.id),
      (g.family_id, g.claimed_by, 'save', save, g.title, g.id),
      (g.family_id, g.claimed_by, 'spend', g.pay_cents - tithe - save, g.title, g.id);
  end if;
  if g.points > 0 then
    insert into wos_points (family_id, person_id, delta, reason, gig_id) values (g.family_id, g.claimed_by, g.points, g.title, g.id);
  end if;
  update wos_gigs set status = 'paid', paid_at = now() where id = p_gig;
end $$;

revoke all on function wos_points_balances() from public, anon;
revoke all on function wos_ask_prize(uuid, uuid) from public, anon;
revoke all on function wos_answer_prize(uuid, boolean) from public, anon;
grant execute on function wos_points_balances() to authenticated;
grant execute on function wos_ask_prize(uuid, uuid) to authenticated;
grant execute on function wos_answer_prize(uuid, boolean) to authenticated;

-- Starter prizes (from the approved mockup). Parents edit these on their phones.
insert into wos_prizes (family_id, title, cost)
select f.id, t.title, t.cost from wos_families f
cross join (values ('Extra bedtime story', 5), ('Pick the family movie', 10), ('Ice cream after dinner', 15),
  ('Pick Saturday breakfast', 15), ('Stay up 30 minutes late', 20), ('Day out with Dad', 50), ('Day out with Mom', 50), ('Friend sleepover', 60)) t(title, cost)
where not exists (select 1 from wos_prizes);

-- Kids change their own PIN: they must know the current one. Parents can still reset any PIN (wos_set_pin).
create or replace function wos_change_pin(p_person uuid, p_old text, p_new text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_new !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  if not wos_verify_pin(p_person, coalesce(p_old, '')) then return false; end if;
  update wos_people set pin_hash = crypt(p_new, gen_salt('bf'))
  where id = p_person and family_id = wos_my_family_id();
  return true;
end $$;
revoke all on function wos_change_pin(uuid, text, text) from public, anon;
grant execute on function wos_change_pin(uuid, text, text) to authenticated;
