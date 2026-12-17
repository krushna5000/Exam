-- Row Level Security. Role lives in auth app_metadata.role (service-role writable only).

create or replace function public.is_admin() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$$;

-- Enable RLS + admin full access on every table
do $$
declare t text;
begin
  foreach t in array array[
    'colleges','students','drives','drive_students','sections','questions',
    'attempts','attempt_answers','attempt_section_scores','attempt_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Students: read-only access to their own rows. No policies on questions, sections,
-- attempt_answers, attempt_section_scores, attempt_logs => students cannot read them.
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
