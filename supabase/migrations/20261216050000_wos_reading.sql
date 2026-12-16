-- Reading (Mind): the Shelf plus reading at home toward a family Trail.
-- A kid starts a book, logs reading at home (minutes and the page they got to), finishes it and
-- "tells it back" (best part, who they'd want on their team, a rating). A parent reads the answers and
-- shelves it, which pays points (Dan picked points as the finish reward, Dec 16; a parent can switch it to
-- a book date or picking family night) and unlocks the movie when the book has one. Read-alouds to the little ones count as reading at home.
-- Minutes read at home move the whole family along the active Trail toward a reward a parent picks.

create table wos_books (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  author text,
  series text,
  series_no int check (series_no between 1 and 99),
  total_pages int check (total_pages between 1 and 5000),
  current_page int not null default 0 check (current_page >= 0),
  status text not null default 'reading' check (status in ('reading', 'finished', 'shelved')),
  has_movie boolean not null default false,
  started_on date not null default (now() at time zone 'America/Denver')::date,
  finished_on date,
  rating smallint check (rating between 1 and 5),
  tell_best text,
  tell_team text,
  confirmed_by uuid references wos_people(id) on delete set null,
  confirmed_at timestamptz,
  points int not null default 0,
  reward_done_at timestamptz,   -- the book date (or other finish reward) happened
  movie_done_at timestamptz,    -- watched the movie
  created_at timestamptz not null default now()
);
create index on wos_books (family_id, person_id, status);

create table wos_reading_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  person_id uuid not null references wos_people(id) on delete cascade, -- who the reading counts for (the listener for a read-aloud)
  reader_id uuid references wos_people(id) on delete set null,         -- read-alouds: who read
  book_id uuid references wos_books(id) on delete set null,
  title text,                                                           -- read-alouds: the picture book
  read_to boolean not null default false,
  minutes int not null check (minutes between 1 and 300),
  on_date date not null default (now() at time zone 'America/Denver')::date,
  created_at timestamptz not null default now()
);
create index on wos_reading_logs (family_id, on_date);

create table wos_reading_trails (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references wos_families(id) on delete cascade,
  title text not null,                 -- "Spring break"
  target_minutes int not null check (target_minutes between 60 and 100000),
  checkpoints jsonb not null default '[]', -- [{ "at": 600, "reward": "Pizza night" }], minutes
  starts_on date not null default (now() at time zone 'America/Denver')::date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table wos_reading_prefs (
  family_id uuid primary key references wos_families(id) on delete cascade,
  finish_reward text not null default 'points' check (finish_reward in ('book_date', 'points', 'activity'))
);

alter table wos_books enable row level security;
alter table wos_reading_logs enable row level security;
alter table wos_reading_trails enable row level security;
alter table wos_reading_prefs enable row level security;

-- Everyone in the family sees the shelves and the trail. A kid (own phone, or the kitchen iPad after
-- their PIN, which the app checks) and parents write books and reading logs.
create policy books_read on wos_books for select to authenticated using (family_id = wos_my_family_id());
create policy books_write on wos_books for all to authenticated
  using (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or wos_is_parent()));
create policy rlogs_read on wos_reading_logs for select to authenticated using (family_id = wos_my_family_id());
create policy rlogs_write on wos_reading_logs for all to authenticated
  using (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or reader_id = wos_my_person_id() or wos_is_parent()))
  with check (family_id = wos_my_family_id() and (wos_my_person_id() is null or person_id = wos_my_person_id() or reader_id = wos_my_person_id() or wos_is_parent()));
create policy trails_read on wos_reading_trails for select to authenticated using (family_id = wos_my_family_id());
create policy trails_write on wos_reading_trails for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());
create policy rprefs_read on wos_reading_prefs for select to authenticated using (family_id = wos_my_family_id());
create policy rprefs_write on wos_reading_prefs for all to authenticated
  using (family_id = wos_my_family_id() and wos_is_parent()) with check (family_id = wos_my_family_id() and wos_is_parent());

-- Only a parent can shelve a book, pay its points, or mark the rewards as done.
create or replace function wos_books_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if wos_is_parent() then return new; end if;
  if tg_op = 'INSERT' then
    if new.status = 'shelved' or new.confirmed_by is not null or new.points <> 0 or new.reward_done_at is not null or new.movie_done_at is not null then
      raise exception 'parents shelve books';
    end if;
    return new;
  end if;
  if new.status = 'shelved' and old.status <> 'shelved' then raise exception 'parents shelve books'; end if;
  if old.status = 'shelved' and new.status <> 'shelved' then raise exception 'parents shelve books'; end if;
  if new.confirmed_by is distinct from old.confirmed_by or new.confirmed_at is distinct from old.confirmed_at
     or new.points <> old.points or new.reward_done_at is distinct from old.reward_done_at
     or new.movie_done_at is distinct from old.movie_done_at then
    raise exception 'parents only';
  end if;
  return new;
end $$;
create trigger wos_books_guard before insert or update on wos_books for each row execute function wos_books_guard();

-- A parent shelves a finished book: it goes on the shelf and the points are paid in one step.
create or replace function wos_shelve_book(p_book uuid, p_points int) returns void
language plpgsql security definer set search_path = public as $$
declare b wos_books;
begin
  if not wos_is_parent() then raise exception 'parents only'; end if;
  if p_points < 0 or p_points > 500 then raise exception 'points out of range'; end if;
  select * into b from wos_books where id = p_book and family_id = wos_my_family_id() for update;
  if not found then raise exception 'book not found'; end if;
  if b.status = 'shelved' then return; end if;
  update wos_books set status = 'shelved', confirmed_by = wos_my_person_id(), confirmed_at = now(), points = p_points,
    finished_on = coalesce(finished_on, (now() at time zone 'America/Denver')::date),
    current_page = greatest(current_page, coalesce(total_pages, 0))
  where id = b.id;
  if p_points > 0 then
    insert into wos_points (family_id, person_id, delta, reason) values (b.family_id, b.person_id, p_points, 'Finished ' || b.title);
  end if;
end $$;
revoke all on function wos_shelve_book(uuid, int) from public, anon;
grant execute on function wos_shelve_book(uuid, int) to authenticated;

-- Someone reads to one of the little ones. A big kid who reads to them earns 2 points.
create or replace function wos_log_read_aloud(p_listener uuid, p_reader uuid, p_title text, p_minutes int) returns void
language plpgsql security definer set search_path = public as $$
declare fam uuid := wos_my_family_id(); rrole wos_person_role;
begin
  if fam is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from wos_people where id = p_listener and family_id = fam) then raise exception 'not in family'; end if;
  if p_reader is not null then
    select role into rrole from wos_people where id = p_reader and family_id = fam;
    if not found then raise exception 'not in family'; end if;
  end if;
  -- Kitchen iPad (no person; the app checks the reader's PIN), a parent, or the reader on their own phone.
  if wos_my_person_id() is not null and not wos_is_parent() and wos_my_person_id() is distinct from p_reader then
    raise exception 'not yours';
  end if;
  if p_minutes < 1 or p_minutes > 300 then raise exception 'minutes out of range'; end if;
  insert into wos_reading_logs (family_id, person_id, reader_id, title, read_to, minutes)
  values (fam, p_listener, p_reader, nullif(left(trim(coalesce(p_title, '')), 120), ''), true, p_minutes);
  if rrole in ('teen', 'kid') then
    insert into wos_points (family_id, person_id, delta, reason)
    select fam, p_reader, 2, 'Read to ' || display_name from wos_people where id = p_listener;
  end if;
end $$;
revoke all on function wos_log_read_aloud(uuid, uuid, text, int) from public, anon;
grant execute on function wos_log_read_aloud(uuid, uuid, text, int) to authenticated;

-- Rocky finished the first Harry Potter book on Dec 15, 2026. It waits for him to tell it back and a parent to shelve it.
insert into wos_books (family_id, person_id, title, author, series, series_no, total_pages, current_page, status, has_movie, started_on, finished_on)
select p.family_id, p.id, 'Harry Potter and the Sorcerer''s Stone', 'J.K. Rowling', 'Harry Potter', 1, 309, 309, 'finished', true, date '2026-11-24', date '2026-12-15'
from wos_people p where p.slug = 'rocky'
  and not exists (select 1 from wos_books b where b.person_id = p.id and b.title = 'Harry Potter and the Sorcerer''s Stone');

insert into wos_reading_prefs (family_id) select id from wos_families on conflict do nothing;

-- A starter trail so the family sees it working; parents rename it and change the rewards on the Parents page.
insert into wos_reading_trails (family_id, title, target_minutes, checkpoints)
select f.id, 'Winter trail', 3000,
  '[{"at":750,"reward":"Pizza and game night"},{"at":1500,"reward":"Sledding and hot cocoa"},{"at":2250,"reward":"Kids pick Saturday breakfast"},{"at":3000,"reward":"Family day out, kids plan it"}]'::jsonb
from wos_families f where not exists (select 1 from wos_reading_trails t where t.family_id = f.id);
