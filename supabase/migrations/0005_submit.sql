-- Phase 4: submit_attempt (atomic, idempotent, server-side scoring) + immutability triggers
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
    join questions q on q.id = (a->>'question_id')::uuid
    join sections sec on sec.id = q.section_id and sec.drive_id = v_attempt.drive_id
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

  -- 6. one score row per section of the drive (including sections with no answers)
  insert into attempt_section_scores (attempt_id, section_id, score, total_marks)
  select p_attempt_id, sec.id,
         coalesce((select sum(aa.marks_awarded) from attempt_answers aa
                    join questions q on q.id = aa.question_id
                   where aa.attempt_id = p_attempt_id and q.section_id = sec.id), 0),
         coalesce((select sum(q.marks) from questions q where q.section_id = sec.id), 0)
    from sections sec where sec.drive_id = v_attempt.drive_id;

  select coalesce(sum(score), 0) into v_score
    from attempt_section_scores where attempt_id = p_attempt_id;

  -- 7. logs: client entries sanitised, then server entries
  insert into attempt_logs (attempt_id, event_type, description, question_id, section_id, event_timestamp, source)
  select p_attempt_id, l->>'event_type', left(coalesce(l->>'description', ''), 500),
         (select q.id from questions q join sections s on s.id = q.section_id
           where q.id = nullif(l->>'question_id', '')::uuid and s.drive_id = v_attempt.drive_id),
         (select s.id from sections s
           where s.id = nullif(l->>'section_id', '')::uuid and s.drive_id = v_attempt.drive_id),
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

-- immutability after submission
create or replace function public.block_post_submit_mutation() returns trigger
language plpgsql as $$
begin
  if tg_table_name = 'attempts' then
    if old.status <> 'in_progress' then raise exception 'attempt_immutable'; end if;
    return new;
  end if;
  if exists (select 1 from attempts a where a.id = old.attempt_id and a.status <> 'in_progress') then
    raise exception 'attempt_immutable';
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;

create trigger attempts_immutable before update on public.attempts
  for each row execute function public.block_post_submit_mutation();
create trigger answers_immutable before update or delete on public.attempt_answers
  for each row execute function public.block_post_submit_mutation();
create trigger section_scores_immutable before update or delete on public.attempt_section_scores
  for each row execute function public.block_post_submit_mutation();

revoke all on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) from public, anon, authenticated;
grant execute on function public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int) to service_role;
