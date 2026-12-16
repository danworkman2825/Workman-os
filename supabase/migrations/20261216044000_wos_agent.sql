-- Workman OS family agent ("Scout"): conversations, an audit log of every action it takes, and
-- requests kids send up to Mom and Dad through it. RLS on every table; everything is scoped to the family.

create table wos_agent_messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,  -- whose conversation
  conversation_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content jsonb not null,           -- Claude API content blocks, stored unchanged so they can be replayed
  created_at timestamptz not null default now()
);
create index on wos_agent_messages (person_id, conversation_id, created_at);

create table wos_agent_actions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,  -- who asked
  conversation_id uuid,
  tool text not null,
  input jsonb not null default '{}',
  summary text not null,            -- plain words, e.g. "Added Soccer, Thu 5:00 PM"
  status text not null check (status in ('done','proposed','confirmed','cancelled','failed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on wos_agent_actions (family_id, created_at desc);

create table wos_agent_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  from_person uuid not null references wos_people(id) on delete cascade,
  kind text not null check (kind in ('goal','event','gig_idea','help','safety','other')),
  summary text not null,
  payload jsonb not null default '{}',   -- what to do if a parent approves (e.g. the goal to create)
  status text not null default 'open' check (status in ('open','approved','declined')),
  decided_by uuid references wos_people(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on wos_agent_requests (family_id, status, created_at desc);

alter table wos_agent_messages enable row level security;
alter table wos_agent_actions enable row level security;
alter table wos_agent_requests enable row level security;

create or replace function wos_agent_role_of(p_person uuid) returns wos_person_role
language sql stable security definer set search_path = public as $$
  select role from wos_people where id = p_person and family_id = wos_my_family_id()
$$;

-- The kitchen iPad account (role 'kitchen'). Defined here because wos_is_kitchen() was never applied.
create or replace function wos_agent_is_kitchen() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(wos_my_role() = 'kitchen', false)
$$;

create or replace function wos_agent_is_me(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wos_people where id = p_person and auth_user_id = auth.uid())
$$;

-- Conversations: your own. Parents can read the younger kids' chats (not Leo's, not each other's).
-- The kitchen iPad sees only today's chats of whoever entered their PIN there.
create policy agent_msg_read on wos_agent_messages for select to authenticated using (
  family_id = wos_my_family_id() and (
    wos_agent_is_me(person_id)
    or (wos_is_parent() and wos_agent_role_of(person_id) in ('kid','little'))
    or (wos_agent_is_kitchen() and created_at >= date_trunc('day', now() at time zone 'America/Denver') at time zone 'America/Denver')
  ));
create policy agent_msg_write on wos_agent_messages for insert to authenticated with check (
  family_id = wos_my_family_id() and (wos_agent_is_me(person_id) or wos_agent_is_kitchen()));

-- Action log: parents see everything the agent did; everyone else sees their own.
create policy agent_act_read on wos_agent_actions for select to authenticated using (
  family_id = wos_my_family_id() and (wos_is_parent() or wos_agent_is_me(person_id) or wos_agent_is_kitchen()));
create policy agent_act_write on wos_agent_actions for insert to authenticated with check (
  family_id = wos_my_family_id() and (wos_agent_is_me(person_id) or wos_agent_is_kitchen()));
create policy agent_act_update on wos_agent_actions for update to authenticated using (
  family_id = wos_my_family_id() and (wos_is_parent() or wos_agent_is_me(person_id)));

-- Requests to Mom and Dad: anyone in the family can send one; parents read and decide all of them.
create policy agent_req_read on wos_agent_requests for select to authenticated using (
  family_id = wos_my_family_id() and (wos_is_parent() or wos_agent_is_me(from_person) or wos_agent_is_kitchen()));
create policy agent_req_write on wos_agent_requests for insert to authenticated with check (
  family_id = wos_my_family_id() and status = 'open');
create policy agent_req_decide on wos_agent_requests for update to authenticated using (
  family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());

-- Only signed-in family devices call these helpers.
revoke execute on function wos_agent_role_of(uuid), wos_agent_is_kitchen(), wos_agent_is_me(uuid) from anon, public;
grant execute on function wos_agent_role_of(uuid), wos_agent_is_kitchen(), wos_agent_is_me(uuid) to authenticated;
