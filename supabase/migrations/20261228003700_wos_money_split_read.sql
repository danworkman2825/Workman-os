-- Parents > Manage reads each person's saved jar split. The column was added without read access, so the page crashed.
-- Row security still limits it to the signed-in family.
grant select (money_split) on wos_people to authenticated;
