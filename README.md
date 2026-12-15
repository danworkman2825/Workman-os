# Workman OS

The Workman family's app: responsibilities by MVSCL pillar (Mind, Vitality, Soul, Character, Legacy),
gigs, goals, check-ins and the family calendar. Kind leadership. Not rage.

Stack: Next.js 16 (App Router), React 19, Tailwind 4, Supabase (Postgres + auth + RLS), Vercel.
Installed as a home-screen web app on the kitchen iPad and phones; Capacitor wrap later.

## Run
    npm install
    npm run dev

With no Supabase env vars the app uses demo data in server memory: every PIN is `1234`, Rome taps in.

## Phase 1 (this build)
- `/` kitchen board: team progress, each person's ring and next job, this week's chores
- `/who/[slug]` PIN pad (Rome: one tap). Sets a signed 10-minute "acting as" cookie
- `/me/[slug]` today's jobs grouped by part of day with pillar tags, mood tap, Done for now
- `/parents` responsibilities editor (Dad or Mom PIN), light/dark toggle

## Database
`supabase/migrations/` holds the schema (RLS on every table, PIN hashes never leave Postgres)
and the family seed. Apply in order to the workman-os Supabase project.
