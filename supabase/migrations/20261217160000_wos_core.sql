-- Workman OS core version (Dec 17, 2026).
-- 1. Parent switches: features outside the core are hidden, not deleted, and a parent can turn them back on.
-- 2. Goals are points: every job done is 1 point toward the kid's goal, which has a reward.
-- 3. Money lands in three jars, Fun / Save / My Stuff, after 10% tithing. Parents match what goes into My Stuff.
-- 4. Leo (or any teen) logs a paycheck into the same jars.

-- 1. Feature switches. A missing key means the feature's default (see src/lib/features.ts).
alter table wos_families add column if not exists features jsonb not null default '{}'::jsonb;

create or replace function wos_set_feature(p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  if p_key not in ('jarvis','prizes','reading','mvscl','faith') then raise exception 'unknown feature'; end if;
  update wos_families set features = features || jsonb_build_object(p_key, p_on) where id = wos_my_family_id();
end $$;

-- 2. Points goals.
alter table wos_goals add column if not exists target_points int check (target_points > 0);
alter table wos_goals add column if not exists reward text;
alter table wos_goals add column if not exists started_on date not null default current_date;
alter table wos_goals add column if not exists reached_at timestamptz;

-- Points toward each active personal goal: jobs checked off since the goal started,
-- plus any points a parent or a gig gave since then.
create or replace function wos_goal_points() returns table (goal_id uuid, person_id uuid, points bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.person_id,
    (select count(*) from wos_completions c join wos_responsibilities r on r.id = c.responsibility_id
       where r.person_id = g.person_id and c.on_date >= g.started_on)
    + coalesce((select sum(p.delta) from wos_points p
       where p.person_id = g.person_id and p.delta > 0 and p.created_at >= g.started_on), 0)
  from wos_goals g
  where g.family_id = wos_my_family_id() and g.active and g.person_id is not null and g.target_points is not null
$$;

-- 3. Jars. Spend becomes Fun (the ledger was empty when this ran), My Stuff is new.
do $$ begin
  if exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'wos_bucket' and e.enumlabel = 'spend') then
    alter type wos_bucket rename value 'spend' to 'fun';
  end if;
end $$;
alter type wos_bucket add value if not exists 'stuff';

-- Per-person split, in percent, plus the parents' match on My Stuff. Null = default for their role.
alter table wos_people add column if not exists money_split jsonb;

create or replace function wos_split_for(p_person uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(p.money_split,
    case when p.role = 'teen' then '{"tithing":10,"fun":20,"save":30,"stuff":40,"match":50}'::jsonb
         else '{"tithing":10,"fun":30,"save":30,"stuff":30,"match":100}'::jsonb end)
  from wos_people p where p.id = p_person
$$;

-- Splits money into the jars and adds the parents' match on My Stuff. Internal: callers check who may pay.
create or replace function wos_into_jars(p_person uuid, p_cents int, p_note text, p_gig uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb; fam uuid; t int; f int; v int; st int; m int;
begin
  select family_id into fam from wos_people where id = p_person;
  s := wos_split_for(p_person);
  t := round(p_cents * (s->>'tithing')::numeric / 100);
  f := round(p_cents * (s->>'fun')::numeric / 100);
  v := round(p_cents * (s->>'save')::numeric / 100);
  st := p_cents - t - f - v;
  m := round(st * coalesce((s->>'match')::numeric, 0) / 100);
  insert into wos_ledger (family_id, person_id, bucket, amount_cents, note, gig_id)
  select fam, p_person, b, amt, p_note, p_gig from (values
    ('tithing'::wos_bucket, t), ('fun'::wos_bucket, f), ('save'::wos_bucket, v), ('stuff'::wos_bucket, st)) x(b, amt)
  where amt <> 0;
  if m > 0 then
    insert into wos_ledger (family_id, person_id, bucket, amount_cents, note, gig_id)
    values (fam, p_person, 'stuff', m, 'Parent match: ' || p_note, p_gig);
  end if;
end $$;
revoke all on function wos_into_jars(uuid, int, text, uuid) from public, anon, authenticated;

create or replace function wos_pay_gig(p_gig uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g wos_gigs;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  select * into g from wos_gigs where id = p_gig and family_id = wos_my_family_id() for update;
  if not found or g.status <> 'done' then raise exception 'not ready to pay'; end if;
  if g.goal_id is not null then
    update wos_goals set saved_cents = saved_cents + g.pay_cents where id = g.goal_id;
  elsif g.pay_cents > 0 then
    perform wos_into_jars(g.claimed_by, g.pay_cents, g.title, g.id);
  end if;
  if g.points > 0 then
    insert into wos_points (family_id, person_id, delta, reason, gig_id) values (g.family_id, g.claimed_by, g.points, g.title, g.id);
  end if;
  update wos_gigs set status = 'paid', paid_at = now() where id = p_gig;
end $$;

-- 4. A paycheck from a real job: logged by a parent, or by the person on their own phone.
create or replace function wos_log_paycheck(p_person uuid, p_cents int, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_cents <= 0 or p_cents > 500000 then raise exception 'bad amount'; end if;
  if not exists (select 1 from wos_people where id = p_person and family_id = wos_my_family_id()) then raise exception 'not in family'; end if;
  if not (wos_is_parent() or exists (select 1 from wos_people where id = p_person and auth_user_id = auth.uid())) then
    raise exception 'not allowed';
  end if;
  perform wos_into_jars(p_person, p_cents, coalesce(nullif(trim(p_note), ''), 'Paycheck'), null);
end $$;

-- Parents set someone's split (percent of each dollar, plus the My Stuff match).
create or replace function wos_set_split(p_person uuid, p_split jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare total int;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  total := coalesce((p_split->>'tithing')::int,0) + coalesce((p_split->>'fun')::int,0) + coalesce((p_split->>'save')::int,0) + coalesce((p_split->>'stuff')::int,0);
  if total <> 100 then raise exception 'split must add up to 100'; end if;
  update wos_people set money_split = p_split where id = p_person and family_id = wos_my_family_id();
end $$;

revoke all on function wos_set_feature(text, boolean) from public, anon;
revoke all on function wos_goal_points() from public, anon;
revoke all on function wos_split_for(uuid) from public, anon;
revoke all on function wos_log_paycheck(uuid, int, text) from public, anon;
revoke all on function wos_set_split(uuid, jsonb) from public, anon;
grant execute on function wos_set_feature(text, boolean) to authenticated;
grant execute on function wos_goal_points() to authenticated;
grant execute on function wos_split_for(uuid) to authenticated;
grant execute on function wos_log_paycheck(uuid, int, text) to authenticated;
grant execute on function wos_set_split(uuid, jsonb) to authenticated;
