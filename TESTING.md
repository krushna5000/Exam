# Testing

## Automated
| Command | What it covers | Result |
|---|---|---|
| `npm run typecheck` | TypeScript strict | pass |
| `npm run test` | Unit: IST conversion, status boundaries, domain IDs, per-domain and all-domains ranking/ties, zod schemas, blob version check, no `correct_option_id` in student exam data | pass |
| `npm run concurrency-test` | Needs a dedicated test Supabase project. Multi-domain drive isolation, DB guards (domain mismatch, student domain lock, drive_domains delete guard), `PAPER_NOT_READY`, per-paper lock, 50 parallel starts, 200 concurrent students, 10 parallel identical submits, window matrix, deadline + grace, scoring, invalid payloads, rollback on error, immutability | **not run yet** (needs your project) |
| `npm run audit` | Build output: no service-role or Redis secret in `.next/static`, answer key only in admin chunks, every route guarded | pass (dummy secrets) |
| `supabase/audit.sql` | RLS on all tables, function grants, student-readable policies | **run in production SQL editor** |

## Manual checklist
Fill in Result after running on a deployed environment. Move `drives.scheduled_start` with SQL to test windows.

| # | Check | Result |
|---|---|---|
| 1 | Student sign-in works; wrong portal rejected | |
| 2 | Disabled student cannot sign in | |
| 3 | Start at 29:59 after start: allowed. At 30:01: `Login window closed` | |
| 4 | Refresh mid-exam: answers, position, timer restored | |
| 5 | Close and reopen tab (Resume Exam) works, also after the window | |
| 6 | New browser after the window: `Test already began` | |
| 7 | Network off during submit, then on: retries, one set of rows | |
| 8 | Double-click Submit: one submission | |
| 9 | Timer reaches 0: auto-submit, status `timed_out`, on leaderboard | |
| 10 | Total score correct on leaderboard | |
| 11 | Second browser: leaderboard updates within ~2 s, no polling in network tab | |
| 12 | Leaderboard for Drive A ignores Drive B submissions | |
| 13 | `export?top=3&domainId=all`: names-only sheets per domain, three rows per sheet, no scores | |
| 14 | 360 px width: drawer sidebar, 40 px tap targets | |
| 15 | Student opening `/admin` and `/api/admin/*`: redirected / 403 | |
| 16 | Student requesting another student's attempt: 403 | |
| 17 | Student JWT cannot `select` from questions / attempt_* via REST | |

## Security audit
1. No answer key in student responses, Redis or localStorage: unit test + bundle check (pass). Inspect one live `/start` response and localStorage once.
2. Student routes take identity from the session only (`requireStudent`; ids in bodies are checked against it).
3. Secrets absent from `.next/static`: `npm run audit`.
4. to 6. RLS, function grants, student REST access: `supabase/audit.sql` and manual check 17.
7. Passwords appear only in the one-time admin API response.
8. All routes with input use zod; `handleError` never returns stack traces or SQL.
