-- Phase 8: One drive, multiple domain papers.
-- NOTE: Existing rows are preserved and backfilled in place before dropping legacy columns/triggers.

-- 1. New drive_domains link table (1 drive -> m domains)
create table public.drive_domains (
  id         uuid primary key default gen_random_uuid(),
  drive_id   uuid not null references public.drives(id) on delete cascade,
  domain_id  text not null references public.domains(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (drive_id, domain_id)
);

create index on public.drive_domains (domain_id);

alter table public.drive_domains enable row level security;
create policy admin_all on public.drive_domains
  for all using (public.is_admin()) with check (public.is_admin());

-- 2. Backfill drive_domains from drives.domain_id, then drop old triggers & drives.domain_id
insert into public.drive_domains (drive_id, domain_id)
select id, domain_id from public.drives
on conflict (drive_id, domain_id) do nothing;

drop trigger if exists drives_domain_change_check on public.drives;
drop trigger if exists drive_students_domain_check on public.drive_students;
drop trigger if exists students_domain_change_check on public.students;
drop function if exists public.block_linked_domain_change();

-- 3. Questions: add domain_id, backfill from drive's legacy domain, bind to drive_domains
alter table public.questions add column domain_id text;

update public.questions q
   set domain_id = d.domain_id
  from public.drives d
 where d.id = q.drive_id;

alter table public.questions alter column domain_id set not null;

-- Drop old unique (drive_id, display_order) regardless of generated constraint name
do $$
declare c_name text;
begin
  select conname into c_name
    from pg_constraint
   where conrelid = 'public.questions'::regclass
     and contype = 'u'
     and conkey = array(
       select attnum from pg_attribute
        where attrelid = 'public.questions'::regclass
          and attname in ('drive_id', 'display_order')
        order by attname
     );
  if c_name is not null then
    execute format('alter table public.questions drop constraint %I', c_name);
  end if;
end $$;

drop index if exists public.questions_drive_id_display_order_idx;

alter table public.questions
  add constraint questions_drive_domain_fkey
  foreign key (drive_id, domain_id)
  references public.drive_domains (drive_id, domain_id)
  on delete cascade;

alter table public.questions
  add constraint questions_drive_domain_order_unique
  unique (drive_id, domain_id, display_order);

create index on public.questions (drive_id, domain_id, display_order);

-- Now safe to drop drives.domain_id
alter table public.drives drop column domain_id;

-- 4. Attempts: add domain_id, backfill from student's domain
alter table public.attempts add column domain_id text references public.domains(id);

update public.attempts a
   set domain_id = s.domain_id
  from public.students s
 where s.id = a.student_id;

alter table public.attempts alter column domain_id set not null;

create index on public.attempts (drive_id, domain_id, status);

-- 5. drive_students trigger: drive must include the student's domain_id
create or replace function public.enforce_drive_student_domain() returns trigger
language plpgsql as $$
declare
  v_student_domain text;
begin
  select domain_id into v_student_domain from public.students where id = new.student_id;
  if v_student_domain is null or not exists (
    select 1 from public.drive_domains
     where drive_id = new.drive_id and domain_id = v_student_domain
  ) then
    raise exception 'domain_mismatch: drive does not include student domain (%)', coalesce(v_student_domain, 'null')
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger drive_students_domain_check
  before insert or update on public.drive_students
  for each row execute function public.enforce_drive_student_domain();

-- 6. students.domain_id guard: fixed once registered in any drive or having any attempt
create or replace function public.block_student_domain_change() returns trigger
language plpgsql as $$
begin
  if new.domain_id is distinct from old.domain_id then
    if exists (select 1 from public.drive_students where student_id = old.id)
       or exists (select 1 from public.attempts where student_id = old.id) then
      raise exception 'student_domain_locked: cannot change domain once student is registered in a drive or has an attempt'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger students_domain_change_check
  before update of domain_id on public.students
  for each row execute function public.block_student_domain_change();

-- 7. drive_domains delete guard: block if students or attempts exist for (drive, domain), or if last domain of drive
create or replace function public.guard_drive_domain_delete() returns trigger
language plpgsql as $$
begin
  -- Allow cascading deletes when the parent drive row itself is being deleted
  if not exists (select 1 from public.drives where id = old.drive_id) then
    return old;
  end if;

  if exists (
    select 1 from public.drive_students ds
    join public.students s on s.id = ds.student_id
    where ds.drive_id = old.drive_id and s.domain_id = old.domain_id
  ) then
    raise exception 'drive_domain_in_use: cannot remove domain (%) while students of that domain are registered in the drive', old.domain_id
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.attempts
    where drive_id = old.drive_id and domain_id = old.domain_id
  ) then
    raise exception 'drive_domain_in_use: cannot remove domain (%) while attempts exist for this drive and domain', old.domain_id
      using errcode = '23514';
  end if;

  if (select count(*) from public.drive_domains where drive_id = old.drive_id) <= 1 then
    raise exception 'drive_requires_domain: a drive must have at least one domain'
      using errcode = '23514';
  end if;

  return old;
end $$;

create trigger drive_domains_delete_guard
  before delete on public.drive_domains
  for each row execute function public.guard_drive_domain_delete();

-- 8. Rewrite start_attempt: multi-domain eligibility, PAPER_NOT_READY, store attempts.domain_id
create or replace function public.start_attempt(p_drive_id uuid, p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_drive          public.drives%rowtype;
  v_attempt        public.attempts%rowtype;
  v_student_domain text;
  v_now            timestamptz := now();
  v_win_end        timestamptz;
  v_created        boolean := false;
begin
  select * into v_drive from drives where id = p_drive_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'DRIVE_NOT_FOUND');
  end if;

  select domain_id into v_student_domain from students where id = p_student_id;
  if v_student_domain is null
     or not exists (select 1 from drive_domains where drive_id = p_drive_id and domain_id = v_student_domain)
     or not exists (select 1 from drive_students where drive_id = p_drive_id and student_id = p_student_id) then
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

    -- Empty paper must never consume the student's single attempt
    if not exists (
      select 1 from questions
       where drive_id = p_drive_id and domain_id = v_student_domain
    ) then
      return jsonb_build_object('ok', false, 'code', 'PAPER_NOT_READY');
    end if;

    insert into attempts (drive_id, student_id, domain_id, login_at, started_at)
    values (p_drive_id, p_student_id, v_student_domain, v_now, v_now)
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
    'domain_id', v_attempt.domain_id,
    'started_at', v_attempt.started_at,
    'deadline',   v_attempt.started_at + make_interval(mins => v_drive.duration_minutes),
    'server_now', clock_timestamp());
end $$;

revoke all on function public.start_attempt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.start_attempt(uuid, uuid) to service_role;

-- 9. Rewrite submit_attempt: validate answers & logs against attempt's (drive_id, domain_id)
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

  -- 4. validate payload: unique questions of this (drive_id, domain_id) paper, valid option ids
  select count(*), count(distinct (a->>'question_id')::uuid) into v_total, v_distinct
    from jsonb_array_elements(p_answers) a;

  select count(*) into v_valid
    from jsonb_array_elements(p_answers) a
    join questions q
      on q.id = (a->>'question_id')::uuid
     and q.drive_id = v_attempt.drive_id
     and q.domain_id = v_attempt.domain_id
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
           where q.id = nullif(l->>'question_id', '')::uuid
             and q.drive_id = v_attempt.drive_id
             and q.domain_id = v_attempt.domain_id),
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

revoke all on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) from public, anon, authenticated;
grant execute on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) to service_role;
