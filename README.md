# Devanta.Tech

Next.js (App Router) + Tailwind + Supabase (Postgres, Auth) + Upstash Redis, deployed on Vercel.

## Setup
1. `npm install`
2. Create a Supabase project. Copy `.env.example` to `.env.local` and fill in the keys.
3. Apply migrations (`supabase link` then `supabase db push`, or paste the files in `supabase/migrations/`
   into the SQL editor in order).
4. Create the first admin: `npm run create-admin -- admin@example.com 'StrongPassword123'`
5. `npm run dev`
   - Admin: http://localhost:3000/admin/login
   - Student: http://localhost:3000/login

## Phase 1 checks
- Admin signs in at `/admin/login` and lands on `/admin`.
- A student account is rejected at `/admin/login` with `WRONG_PORTAL` (and the reverse).
- Visiting `/admin` or `/exam` while signed out redirects to the login page.
- `GET /api/auth/me` returns the correct role.
- RLS enabled on all tables: `select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;` returns no rows.

## Phase 2 checks
- Create a college, then a drive at 10:00 IST: it displays 10:00 IST and is stored as 04:30 UTC.
- Paste students on the drive's Students tab (`name, email, roll number, domain`): Auth users, `students` rows and `drive_students` rows are created and
  passwords are shown once (CSV download). Registering the same email for another drive reuses the account if their domain matches.
- Disable a student: login is rejected. Enable: login works again. Reset password returns a new password once.
- Add questions per domain on the drive's Questions tab. After any attempt row exists for that `(drive, domain)` paper, edits to that paper return `DRIVE_LOCKED`.
- With Upstash configured, editing a question deletes the key `exam:drive:{id}:domain:{domainId}:questions`.

## Scripts
`npm run typecheck`, `npm run test`, `npm run audit` (build-output security checks),
`npm run concurrency-test` (dedicated test project only, see `TESTING.md`).

## Deployment (Vercel)
1. Import the repository. Set all variables from `.env.example`. `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_*`
   must NOT have the `NEXT_PUBLIC_` prefix.
2. Apply migrations `0001` to `0007` to the production Supabase project (`supabase db push`).
3. In Supabase: confirm Realtime is on for `public.attempts` (`0003`), and disable public sign-ups
   (Auth settings). Accounts are admin-created only.
4. Run `supabase/audit.sql` in the SQL editor and check the expected results.
5. Create the first admin: `npm run create-admin -- admin@example.com 'StrongPassword123'`
6. Smoke test: create a drive with one or more domains starting in about 5 minutes, register students in those domains, add 3 questions per domain,
   take and submit the exam, watch the live leaderboard, download the export.
"# devanta_drive" 
