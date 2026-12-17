-- Phase 7: Domain-based flat papers (sections removed).
-- NOTE: There is no real data yet, so this migration drops and recreates the affected tables
-- instead of migrating rows.

-- 1. Drop old triggers and tables
drop trigger if exists section_scores_immutable on public.attempt_section_scores;
drop trigger if exists answers_immutable on public.attempt_answers;
drop trigger if exists attempts_immutable on public.attempts;

drop table if exists public.attempt_section_scores cascade;
drop table if exists public.attempt_logs cascade;
drop table if exists public.attempt_answers cascade;
drop table if exists public.attempts cascade;
drop table if exists public.questions cascade;
drop table if exists public.sections cascade;
drop table if exists public.drive_students cascade;
drop table if exists public.drives cascade;
drop table if exists public.students cascade;

-- 2. Domains table + seed
create table public.domains (
  id          text primary key check (id ~ '^[A-Z0-9_]+$'),
  name        text not null unique,
  created_at  timestamptz not null default now()
);

insert into public.domains (id, name) values
  ('FULL_STACK',   'Full Stack Developer Intern'),
  ('AI_ENG',       'AI Engineer Intern'),
  ('DATA_ENG',     'Data Engineer Intern'),
  ('DATA_ANALYST', 'Data Analyst Intern');

-- 3. Recreate affected tables for domain-based flat papers
create table public.students (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid not null unique references auth.users(id) on delete restrict,
  full_name     text not null,
  email         text not null unique,
  college_id    uuid not null references public.colleges(id),
  domain_id     text not null references public.domains(id),
  roll_number   text not null,
  status        text not null default 'active' check (status in ('active','disabled')),
  created_at    timestamptz not null default now(),
  unique (college_id, roll_number)
);

create table public.drives (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  college_id           uuid not null references public.colleges(id),
  domain_id            text not null references public.domains(id),
  scheduled_start      timestamptz not null,
  duration_minutes     int  not null check (duration_minutes > 0),
  login_window_minutes int  not null default 30 check (login_window_minutes >= 0),
  status               text not null default 'scheduled' check (status in ('scheduled','active','completed')),
  created_at           timestamptz not null default now()
);

create table public.drive_students (
  id          uuid primary key default gen_random_uuid(),
  drive_id    uuid not null references public.drives(id) on delete cascade,
  student_id  uuid not null references public.students(id) on delete restrict,
  created_at  timestamptz not null default now(),
  unique (drive_id, student_id)
);

create table public.questions (
  id                 uuid primary key default gen_random_uuid(),
  drive_id           uuid not null references public.drives(id) on delete cascade,
  question_text      text not null,
  options            jsonb not null check (jsonb_typeof(options) = 'array'),
  correct_option_id  text  not null,
  marks              int   not null check (marks > 0),
  display_order      int   not null,
  unique (drive_id, display_order)
);

create table public.attempts (
  id             uuid primary key default gen_random_uuid(),
  drive_id       uuid not null references public.drives(id),
  student_id     uuid not null references public.students(id),
  login_at       timestamptz not null default now(),
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  status         text not null default 'in_progress' check (status in ('in_progress','submitted','timed_out')),
  submission_id  uuid unique,
  total_score    int,
  created_at     timestamptz not null default now(),
  unique (drive_id, student_id)
);

create table public.attempt_answers (
  id                  uuid primary key default gen_random_uuid(),
  attempt_id          uuid not null references public.attempts(id) on delete cascade,
  question_id         uuid not null references public.questions(id),
  selected_option_id  text not null,
  is_correct          boolean not null,
  marks_awarded       int not null default 0,
  unique (attempt_id, question_id)
);

create table public.attempt_logs (
  id               bigint generated always as identity primary key,
  attempt_id       uuid not null references public.attempts(id) on delete cascade,
  event_type       text not null,
  description      text not null,
  question_id      uuid references public.questions(id) on delete set null,
  event_timestamp  timestamptz not null,
  source           text not null check (source in ('client','server')),
  created_at       timestamptz not null default now()
);

-- 4. Indexes
create index on public.students (domain_id);
create index on public.drives (domain_id);
create index on public.drive_students (student_id);
create index on public.questions (drive_id, display_order);
create index on public.attempts (drive_id, status);
create index on public.attempt_answers (question_id);
create index on public.attempt_logs (attempt_id, event_timestamp, id);

-- 5. Enforce matching domain_id between drive_students, drives, and students
create or replace function public.enforce_drive_student_domain() returns trigger
language plpgsql as $$
declare
  v_drive_domain   text;
  v_student_domain text;
begin
  select domain_id into v_drive_domain from public.drives where id = new.drive_id;
  select domain_id into v_student_domain from public.students where id = new.student_id;
  if v_drive_domain is null or v_student_domain is null or v_drive_domain <> v_student_domain then
    raise exception 'domain_mismatch: student domain (%) does not match drive domain (%)', v_student_domain, v_drive_domain
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger drive_students_domain_check
  before insert or update on public.drive_students
  for each row execute function public.enforce_drive_student_domain();

create or replace function public.block_linked_domain_change() returns trigger
language plpgsql as $$
begin
  if new.domain_id is distinct from old.domain_id then
    if tg_table_name = 'drives' and exists (
      select 1 from public.drive_students ds
      join public.students s on s.id = ds.student_id
      where ds.drive_id = old.id and s.domain_id <> new.domain_id
    ) then
      raise exception 'domain_mismatch: drive has registered students of another domain' using errcode = '23514';
    end if;
    if tg_table_name = 'students' and exists (
      select 1 from public.drive_students ds
      join public.drives d on d.id = ds.drive_id
      where ds.student_id = old.id and d.domain_id <> new.domain_id
    ) then
      raise exception 'domain_mismatch: student is registered in a drive of another domain' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger drives_domain_change_check
  before update of domain_id on public.drives
  for each row execute function public.block_linked_domain_change();

create trigger students_domain_change_check
  before update of domain_id on public.students
  for each row execute function public.block_linked_domain_change();

-- 6. RLS + policies (equivalent to 0002; domains is admin-only)
do $$
declare t text;
begin
  foreach t in array array[
    'domains','students','drives','drive_students','questions',
    'attempts','attempt_answers','attempt_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

create policy student_select_own on public.students
  for select using (auth_user_id = auth.uid());

create policy student_select_own on public.drive_students
  for select using (student_id in (select id from public.students where auth_user_id = auth.uid()));

create policy student_select_own on public.drives
  for select using (id in (
    select ds.drive_id from public.drive_students ds
    join public.students s on s.id = ds.student_id
    where s.auth_user_id = auth.uid()));

create policy student_select_own on public.attempts
  for select using (student_id in (select id from public.students where auth_user_id = auth.uid()));

-- 7. Realtime publication (equivalent to 0003)
alter publication supabase_realtime add table public.attempts;

-- 8. start_attempt (equivalent to 0004, with domain check)
create or replace function public.start_attempt(p_drive_id uuid, p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_drive    public.drives%rowtype;
  v_attempt  public.attempts%rowtype;
  v_now      timestamptz := now();
  v_win_end  timestamptz;
  v_created  boolean := false;
begin
  select * into v_drive from drives where id = p_drive_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'DRIVE_NOT_FOUND');
  end if;

  if not exists (
    select 1 from drive_students ds
    join students s on s.id = ds.student_id
    where ds.drive_id = p_drive_id and ds.student_id = p_student_id and s.domain_id = v_drive.domain_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'NOT_ELIGIBLE');
  end if;

  v_win_end := v_drive.scheduled_start + make_interval(mins => v_drive.login_window_minutes);

  if v_now < v_drive.scheduled_start then
    return jsonb_build_object('ok', false, 'code', 'NOT_STARTED',
      'scheduled_start', v_drive.scheduled_start, 'server_now', v_now);
  end if;

  select * into v_attempt from attempts
   where drive_id = p_drive_id and student_id = p_student_id;

  if found then
    if v_now > v_win_end then
      return jsonb_build_object('ok', false, 'code', 'TEST_ALREADY_BEGAN');
    end if;
    if v_attempt.status <> 'in_progress' then
      return jsonb_build_object('ok', false, 'code', 'ALREADY_SUBMITTED', 'attempt_id', v_attempt.id);
    end if;
  else
    if v_now > v_win_end then
      return jsonb_build_object('ok', false, 'code', 'LOGIN_WINDOW_CLOSED');
    end if;

    insert into attempts (drive_id, student_id, login_at, started_at)
    values (p_drive_id, p_student_id, v_now, v_now)
    on conflict (drive_id, student_id) do nothing
    returning * into v_attempt;

    if found then
      v_created := true;
    else
      select * into v_attempt from attempts
       where drive_id = p_drive_id and student_id = p_student_id;
    end if;
  end if;

  insert into attempt_logs (attempt_id, event_type, description, event_timestamp, source)
  values (v_attempt.id, 'exam_login', 'Student logged in to the examination', v_now, 'server');
  if v_created then
    insert into attempt_logs (attempt_id, event_type, description, event_timestamp, source)
    values (v_attempt.id, 'attempt_created', 'Examination attempt created', v_now, 'server');
  end if;

  return jsonb_build_object(
    'ok', true, 'created', v_created, 'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at,
    'deadline',   v_attempt.started_at + make_interval(mins => v_drive.duration_minutes),
    'server_now', clock_timestamp());
end $$;

revoke all on function public.start_attempt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.start_attempt(uuid, uuid) to service_role;

-- 9. submit_attempt (flat model; scores into attempts.total_score only) + immutability triggers
create or replace function public.submit_attempt(
  p_attempt_id uuid, p_student_id uuid, p_submission_id uuid,
  p_answers jsonb, p_logs jsonb, p_trigger text, p_grace_seconds int default 60
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_attempt  public.attempts%rowtype;
  v_drive    public.drives%rowtype;
  v_now      timestamptz := now();
  v_deadline timestamptz;
  v_total    int;
  v_distinct int;
  v_valid    int;
  v_score    int;
  v_status   text;
begin
  p_answers := coalesce(p_answers, '[]'::jsonb);
  p_logs    := coalesce(p_logs,    '[]'::jsonb);

  -- 1. lock the attempt row; ownership is enforced by the student_id filter
  select * into v_attempt from attempts
   where id = p_attempt_id and student_id = p_student_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'ATTEMPT_NOT_FOUND');
  end if;

  -- 2. idempotency
  if v_attempt.status <> 'in_progress' then
    if v_attempt.submission_id = p_submission_id then
      return jsonb_build_object('ok', true, 'replayed', true,
        'attempt_id', v_attempt.id, 'submitted_at', v_attempt.submitted_at, 'status', v_attempt.status);
    end if;
    return jsonb_build_object('ok', false, 'code', 'ALREADY_SUBMITTED');
  end if;

  -- 3. deadline (database clock; grace covers network latency for auto-submit)
  select * into v_drive from drives where id = v_attempt.drive_id;
  v_deadline := v_attempt.started_at + make_interval(mins => v_drive.duration_minutes);
  if v_now > v_deadline + make_interval(secs => p_grace_seconds) then
    return jsonb_build_object('ok', false, 'code', 'DEADLINE_PASSED');
  end if;

  -- 4. validate payload: unique questions of this drive, valid option ids
  select count(*), count(distinct (a->>'question_id')::uuid) into v_total, v_distinct
    from jsonb_array_elements(p_answers) a;

  select count(*) into v_valid
    from jsonb_array_elements(p_answers) a
    join questions q on q.id = (a->>'question_id')::uuid and q.drive_id = v_attempt.drive_id
   where jsonb_path_exists(q.options, '$[*] ? (@.id == $o)',
                           jsonb_build_object('o', a->>'option_id'));

  if v_total <> v_distinct or v_total <> v_valid then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PAYLOAD');
  end if;

  -- 5. evaluate on the server (scores never come from the client)
  insert into attempt_answers (attempt_id, question_id, selected_option_id, is_correct, marks_awarded)
  select p_attempt_id, q.id, a->>'option_id',
         (q.correct_option_id = a->>'option_id'),
         case when q.correct_option_id = a->>'option_id' then q.marks else 0 end
    from jsonb_array_elements(p_answers) a
    join questions q on q.id = (a->>'question_id')::uuid;

  -- 6. total score into attempts.total_score only
  select coalesce(sum(marks_awarded), 0) into v_score
    from attempt_answers where attempt_id = p_attempt_id;

  -- 7. logs: client entries sanitised, then server entries
  insert into attempt_logs (attempt_id, event_type, description, question_id, event_timestamp, source)
  select p_attempt_id, l->>'event_type', left(coalesce(l->>'description', ''), 500),
         (select q.id from questions q
           where q.id = nullif(l->>'question_id', '')::uuid and q.drive_id = v_attempt.drive_id),
         least(greatest(coalesce((l->>'timestamp')::timestamptz, v_now), v_attempt.started_at), v_now),
         'client'
    from jsonb_array_elements(p_logs) with ordinality as t(l, ord)
   where ord <= 5000
   order by ord;

  insert into attempt_logs (attempt_id, event_type, description, event_timestamp, source)
  values (p_attempt_id, 'submission_received',
          case when p_trigger = 'auto' then 'Examination auto-submitted at timeout'
               else 'Examination submitted by student' end, v_now, 'server');
  if p_trigger = 'auto' then
    insert into attempt_logs (attempt_id, event_type, description, event_timestamp, source)
    values (p_attempt_id, 'exam_timeout', 'Examination time expired', v_now, 'server');
  end if;

  -- 8. flip the status last
  v_status := case when p_trigger = 'auto' then 'timed_out' else 'submitted' end;
  update attempts set status = v_status, submitted_at = v_now,
         submission_id = p_submission_id, total_score = v_score
   where id = p_attempt_id;

  return jsonb_build_object('ok', true, 'attempt_id', p_attempt_id,
                            'submitted_at', v_now, 'status', v_status);
end $$;

create trigger attempts_immutable before update on public.attempts
  for each row execute function public.block_post_submit_mutation();
create trigger answers_immutable before update or delete on public.attempt_answers
  for each row execute function public.block_post_submit_mutation();

revoke all on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) from public, anon, authenticated;
grant execute on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) to service_role;
