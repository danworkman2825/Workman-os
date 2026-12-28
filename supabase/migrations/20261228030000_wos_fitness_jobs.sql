-- Fitness jobs: a kid's pushups, runs and ball work are checked off on their training page instead of the daily list.
-- They stay the same jobs, so points, streaks and finishing the day still count them. Nothing is removed.
alter table wos_responsibilities add column if not exists fitness boolean not null default false;
-- Today's exercise jobs. Other health jobs (like brushing teeth) stay on the daily list.
update wos_responsibilities set fitness = true
where active and not fitness and pillar = 'vitality'
  and title ~* '(push ?up|squat|jump|\mrun\M|mile|soccer|stretch|tumbl)';
