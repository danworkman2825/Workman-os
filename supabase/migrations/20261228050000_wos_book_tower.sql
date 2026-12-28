-- Reading is about finished books now. Each finished book a parent says yes to goes on one family
-- tower, as thick as its page count, and the whole family earns a reward when the tower reaches a mark.
-- Additive only: books already on the shelf stay and count. The minutes log and the old trail tables
-- are left as they are, just no longer used by the app.

create table if not exists wos_book_towers (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  -- [{ "at": 1000, "reward": "Donut run", "given": false }], at = pages
  marks jsonb not null default '[]' check (jsonb_typeof(marks) = 'array'),
  started_at timestamptz not null default now(), -- books a parent counted since then are on this tower
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists wos_book_towers_one_active on wos_book_towers (family_id) where active;

alter table wos_book_towers enable row level security;
drop policy if exists towers_read on wos_book_towers;
create policy towers_read on wos_book_towers for select to authenticated using (family_id = wos_my_family_id());
drop policy if exists towers_write on wos_book_towers;
create policy towers_write on wos_book_towers for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());

-- Finish this tower and start an empty one with the same rewards, in one step.
create or replace function wos_next_book_tower() returns void
language plpgsql security definer set search_path = public as $$
declare t wos_book_towers;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  select * into t from wos_book_towers where family_id = wos_my_family_id() and active for update;
  if not found then raise exception 'no tower'; end if;
  update wos_book_towers set active = false where id = t.id;
  insert into wos_book_towers (family_id, marks)
  values (t.family_id, (select coalesce(jsonb_agg(m || '{"given": false}'::jsonb order by (m->>'at')::int), '[]'::jsonb) from jsonb_array_elements(t.marks) m));
end $$;
revoke all on function wos_next_book_tower() from public, anon;
grant execute on function wos_next_book_tower() to authenticated;

-- The first tower starts early enough to hold every book already on the shelf.
insert into wos_book_towers (family_id, started_at, marks)
select f.id, timestamptz '2026-12-01 00:00:00-07',
  '[{"at":1000,"reward":"Donut run","given":false},{"at":2000,"reward":"Pizza and game night","given":false},{"at":3500,"reward":"Bowling","given":false},{"at":5000,"reward":"Family day out, kids plan it","given":false}]'::jsonb
from wos_families f where not exists (select 1 from wos_book_towers t where t.family_id = f.id);
