-- The kitchen iPad signs in as the family "Kitchen" account.
-- The app only opens the parents' editor after a parent PIN, so the kitchen account may edit responsibilities.
-- The kitchen can see today's moods (so a kid sees what they tapped) but not anyone's history.
create or replace function wos_is_kitchen() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(wos_my_role() = 'kitchen', false)
$$;

drop policy resp_write on wos_responsibilities;
create policy resp_write on wos_responsibilities for all to authenticated
  using (family_id = wos_my_family_id() and (wos_is_parent() or wos_is_kitchen()))
  with check (family_id = wos_my_family_id() and (wos_is_parent() or wos_is_kitchen()));

drop policy mood_read on wos_moods;
create policy mood_read on wos_moods for select to authenticated using (
  family_id = wos_my_family_id()
  and (
    wos_is_parent()
    or person_id in (select id from wos_people where auth_user_id = auth.uid())
    or (wos_is_kitchen() and on_date = (now() at time zone 'America/Denver')::date)
  )
);

-- Sign-ins are linked to people by hand (wos_people.auth_user_id), not in this file, to keep emails out of git.
