-- Board notes: short notes from Mom and Dad (or their AI routines) on the kitchen board and a kid's screen.
-- for_person null = the whole family. A personal note goes away when that person taps "Got it"; every note expires.
create table wos_notes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  for_person uuid references wos_people(id) on delete cascade,
  from_person uuid references wos_people(id) on delete set null,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  seen_at timestamptz
);
create index on wos_notes (family_id, expires_at);
alter table wos_notes enable row level security;

create policy notes_board_read on wos_notes for select to authenticated using (family_id = wos_my_family_id());
create policy notes_board_write on wos_notes for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());

-- "Got it" from a kid (kitchen iPad or their own phone). The app checks the PIN before calling this.
create or replace function wos_note_seen(p_note uuid) returns void
language sql security definer set search_path = public as $$
  update wos_notes set seen_at = now()
  where id = p_note and family_id = wos_my_family_id() and for_person is not null and seen_at is null;
$$;
revoke all on function wos_note_seen(uuid) from public, anon;
grant execute on function wos_note_seen(uuid) to authenticated;
