-- Money is just what a kid earned from $ gigs: no jars, no tithing split, no parents' match.
-- Replaces the split from 20261217160000_wos_core.sql with one plain row per payment. Changes no saved rows.
-- (The bucket column is required, so everything goes under 'fun'. The app no longer reads it.)
create or replace function wos_into_jars(p_person uuid, p_cents int, p_note text, p_gig uuid) returns void
language sql security definer set search_path = public as $$
  insert into wos_ledger (family_id, person_id, bucket, amount_cents, note, gig_id)
  select family_id, p_person, 'fun', p_cents, p_note, p_gig from wos_people where id = p_person;
$$;
revoke all on function wos_into_jars(uuid, int, text, uuid) from public, anon, authenticated;
