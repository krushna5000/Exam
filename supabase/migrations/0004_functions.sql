-- Phase 3: start_attempt (atomic, race-safe; all time decisions use database time)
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

  if not exists (select 1 from drive_students
                 where drive_id = p_drive_id and student_id = p_student_id) then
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
    else  -- lost a race with a concurrent request: read the winner's row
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
