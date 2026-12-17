-- Recruitment Drive schema (BRD section 14) --

create table public.colleges (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now()
);

create table public.students (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid not null unique references auth.users(id) on delete restrict,
  full_name     text not null,
  email         text not null unique,
  college_id    uuid not null references public.colleges(id),
  roll_number   text not null,
  status        text not null default 'active' check (status in ('active','disabled')),
  created_at    timestamptz not null default now(),
  unique (college_id, roll_number)
);

create table public.drives (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  college_id           uuid not null references public.colleges(id),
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

create table public.sections (
  id             uuid primary key default gen_random_uuid(),
  drive_id       uuid not null references public.drives(id) on delete cascade,
  name           text not null,
  display_order  int  not null,
  unique (drive_id, name),
  unique (drive_id, display_order)
);

create table public.questions (
  id                 uuid primary key default gen_random_uuid(),
  section_id         uuid not null references public.sections(id) on delete cascade,
  question_text      text not null,
  options            jsonb not null check (jsonb_typeof(options) = 'array'),
  correct_option_id  text  not null,
  marks              int   not null check (marks > 0),
  display_order      int   not null,
  unique (section_id, display_order)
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

create table public.attempt_section_scores (
  id           uuid primary key default gen_random_uuid(),
  attempt_id   uuid not null references public.attempts(id) on delete cascade,
  section_id   uuid not null references public.sections(id),
  score        int not null,
  total_marks  int not null,
  unique (attempt_id, section_id)
);

create table public.attempt_logs (
  id               bigint generated always as identity primary key,
  attempt_id       uuid not null references public.attempts(id) on delete cascade,
  event_type       text not null,
  description      text not null,
  question_id      uuid references public.questions(id) on delete set null,
  section_id       uuid references public.sections(id) on delete set null,
  event_timestamp  timestamptz not null,
  source           text not null check (source in ('client','server')),
  created_at       timestamptz not null default now()
);

-- Indexes (unique constraints already index their columns)
create index on public.drive_students (student_id);
create index on public.sections (drive_id, display_order);
create index on public.questions (section_id, display_order);
create index on public.attempts (drive_id, status);
create index on public.attempt_answers (question_id);
create index on public.attempt_section_scores (section_id);
create index on public.attempt_logs (attempt_id, event_timestamp, id);
