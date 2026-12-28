# Workman OS

The Workman family's app: responsibilities by MVSCL pillar (Mind, Vitality, Soul, Character, Legacy),
gigs, goals, check-ins and the family calendar.

Stack: Next.js 16 (App Router), React 19, Tailwind 4, Supabase (Postgres + auth + RLS), Vercel.
Installed as a home-screen web app on the kitchen iPad and phones; Capacitor wrap later.

## Run
    npm install
    npm run dev

With no Supabase env vars the app uses demo data in server memory: parent PINs are `1234`; kids tap straight in.

## Phase 1 (this build)
- `/` kitchen board: today's calendar, each person's progress and next job, family progress
- `/who/[slug]` PIN pad for parents. Sets a signed 10-minute "acting as" cookie. Kids skip it
- `/me/[slug]` today's jobs grouped by part of day with pillar tags, mood tap, Done for now
- `/parents` responsibilities editor (Dad or Mom PIN), light/dark toggle

## Database
`supabase/migrations/` holds the schema (RLS on every table, PIN hashes never leave Postgres)
and the family seed. Apply in order to the workman-os Supabase project.

## Updates on open phones
Vercel's skew protection keeps an open page on the version it was loaded from, and home-screen apps are
rarely closed. `components/stay-current.tsx` asks `/api/warm` which version is live when the app opens or comes
back, then reloads (or refreshes the data). It waits on the screens listed in `BUSY`: add any new screen where
a reload would lose someone's place.
