# Decisions

- Roles live in Supabase Auth `app_metadata.role` (writable only with the service-role key).
- Phase 1 ships migrations 0001 (schema), 0002 (RLS), 0003 (realtime). The `start_attempt` /
  `submit_attempt` functions and immutability triggers are added as `0004_functions.sql` in
  Phases 3-4, where they are first used.
- Students get no RLS access to questions, sections, answers, scores or logs. All student reads/writes
  go through server routes using the service-role client after ownership checks.
- Login rejects a student with no `students` row or a non-active status.

## Phase 2
- Admin pages are server components that read through `lib/admin-data.ts` (service-role client, after the
  admin layout guard). Mutations go through the `/api/admin/*` routes and call `router.refresh()`.
- Drive start time is entered as IST wall time and converted to UTC on the server (`istInputToUtcISO`).
- Drive status is derived from time (`effectiveStatus`) and lazily written back when drives are listed.
- Students: an existing email is reused (password untouched) and just mapped to the new drive.
  New accounts get a random 12-char password, returned once. A failed `students` insert deletes the new auth user.
- Lock rule: once any attempt exists for a drive, section/question create, edit and delete return `409 DRIVE_LOCKED`.
- Question option ids are positional letters (a-f); the API validates unique ids and that the correct id exists.
- Redis is optional in dev (no env = skipped). Invalidation never fails an admin request; TTL is the safety net.
- "Completed attempts" = submitted + timed_out; "Submitted" = manual submits only; "Pending" = registered - completed.

## Phase 3
- `start_attempt` lives in `0004_functions.sql`; `/start` maps its result codes to HTTP errors (`Test already began` is returned verbatim).
- Exam state is a single localStorage blob with an in-memory fallback (warning banner shown when storage fails). No network calls on answer/navigation actions.
- Attempt screen is a full-viewport overlay, so it needs no layout changes. `Timer` is part of `ExamHeader`; `SectionBlock`/`QuestionGrid`/`StatusLegend` live in `Sidebar`.
- Question numbers are per section ("Question 3 of 10"), also in admin Answers/Logs.

## Phase 4
- `submit_attempt` + immutability triggers live in `0005_submit.sql`. Scores are computed only in the database.
- Same `submissionId` and payload on every retry. A `409 ALREADY_SUBMITTED` reply is treated as done (the exam is over).
- Accepted limitation: submissions after `deadline + SUBMISSION_GRACE_SECONDS` are rejected (`DEADLINE_PASSED`); unsent answers are then lost.

## Phase 5
- Leaderboard order: total desc, earlier submission, name. Standard competition ranking on total.
- Export cuts ties at the cutoff strictly by that order. The workbook has one sheet and one column.
- Realtime is only a trigger; data is always refetched through `/api/admin/results/:driveId` (no polling).
- Admin Answers/Logs tabs fetch lazily when opened.

## Phase 6
- Unit tests run without a database; `server-only` is aliased to an empty module in `vitest.config.ts`.
- `concurrency-test.ts` cleans up by deleting attempts first (cascades), relying on the immutability trigger allowing deletes once the parent attempt row is gone. Verify on first run.
- The answer key appears only in admin client chunks (`questions`, `attempts/[id]`), which is intended; `npm run audit` fails if it appears elsewhere.

## Phase 7
- Sections and per-section scores (`sections`, `attempt_section_scores`, `section_id`) are removed completely; questions belong directly to `drives` in global `display_order`.
- `domains` uses generated uppercase-underscore text IDs (`FULL_STACK`, `AI_ENG`, `DATA_ENG`, `DATA_ANALYST` seeded in `0006`). New domains created from admin input derive their ID via `generateDomainId` (uppercased, non-alphanumeric runs collapsed to `_`, trimmed, and suffixed `_2`, `_3`, ... on collision) and remain stable once stored.
- Interpretation of "one drive per domain": *(Superseded in Phase 8)* each drive originally held a single `domain_id`.
- Migration `0006_domains_flat_papers.sql` drops and recreates the affected tables instead of migrating rows since no real data exists yet, preserving RLS, realtime publication on `attempts`, and service-role-only function grants.
- `ExamBlob` is bumped to `v: 2` (flat `questions`, `currentQuestionId`); `loadBlob` discards any stale `v: 1` blobs from `localStorage`.

## Phase 8
- Corrected relationship model: `drive_domains` links 1 drive to m domains (`(drive_id, domain_id)` unique); `drives.domain_id` is removed. Questions and exam cache entries are scoped by `(drive_id, domain_id)`, with a composite foreign key on `questions` to `drive_domains` (`on delete cascade`).
- Shared schedule per drive: start time, duration, login window, and derived status stay on `drives` and apply equally to all domains in the drive.
- Student domain 1:1 invariant: `students.domain_id` is required and blocked from changing once the student is registered in any drive or has any attempt (`students_domain_change_check`). Registering an existing email under a different domain is rejected per row.
- Per-paper lock: `assertPaperUnlocked(driveId, domainId)` locks only the `(drive_id, domain_id)` paper once an attempt exists for that pair; other domains in the same drive remain editable.
- `PAPER_NOT_READY`: `start_attempt` checks whether the `(drive, student.domain_id)` paper has at least one question before creating an attempt row, so an empty paper never consumes a student's attempt.
- Leaderboard and export: ranking is computed strictly within each domain (`rankAllDomains` never creates a cross-domain rank); Excel export produces names-only sheets (one sheet per domain named by `domain_id` in the "All domains" export).
- Data-preserving backfill: `0007_multi_domain_drives.sql` backfills `drive_domains`, `questions.domain_id`, and `attempts.domain_id` in place before dropping `drives.domain_id`.
- Exam cache & blob: Redis cache key is `exam:drive:{drive_id}:domain:{domain_id}:questions`; `ExamBlob` is bumped to `v: 3` (adding `domainId` and `domainName`), discarding older blobs.
