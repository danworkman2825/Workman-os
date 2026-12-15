-- Web push subscriptions: one row per device that turned notifications on.
create table wos_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table wos_push_subscriptions enable row level security;

-- People manage only their own devices.
create policy push_own on wos_push_subscriptions for all to authenticated
  using (person_id in (select id from wos_people where auth_user_id = auth.uid()))
  with check (person_id in (select id from wos_people where auth_user_id = auth.uid())
              and family_id = wos_my_family_id());

-- Devices to notify for a set of people in my family (e.g. parents when a kid closes their ring).
create or replace function wos_push_targets(p_people uuid[]) returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth from wos_push_subscriptions s
  where s.family_id = wos_my_family_id() and s.person_id = any(p_people)
$$;

-- Drop a dead subscription (the push service said it is gone).
create or replace function wos_push_forget(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from wos_push_subscriptions where endpoint = p_endpoint and family_id = wos_my_family_id()
$$;

revoke all on function wos_push_targets(uuid[]) from public, anon;
revoke all on function wos_push_forget(text) from public, anon;
grant execute on function wos_push_targets(uuid[]) to authenticated;
grant execute on function wos_push_forget(text) to authenticated;
