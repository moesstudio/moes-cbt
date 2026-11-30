-- ============================================================================
-- MOES CBT - SUPABASE POSTGRESQL SCHEMA, RLS, STORAGE & RPC FUNCTIONS
-- Clean-room architecture for single-school deployment (anti-lemot & secure)
-- ============================================================================

-- 1. EXTENSIONS & SHARED TRIGGERS
create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. TABLES (8 RELATIONAL TABLES)
-- ============================================================================

-- 2.1 Internal Server Secrets (deny-all direct access; used for Kartu Peserta PIN encryption)
create table if not exists public.app_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

insert into public.app_secrets (key, value)
values ('student_pin_key', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

-- 2.2 Staff Profiles (paired with Supabase Auth auth.users)
create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  role text not null default 'operator' check (role in ('admin', 'operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_staff_profiles_role_active
  on public.staff_profiles (role, is_active);

drop trigger if exists trg_staff_profiles_updated_at on public.staff_profiles;
create trigger trg_staff_profiles_updated_at
  before update on public.staff_profiles
  for each row execute function public.set_updated_at();

-- 2.3 School Settings (Singleton row id = 1)
create table if not exists public.school_settings (
  id int primary key default 1 check (id = 1),
  school_name text not null default 'Sekolah Menengah Atas',
  academic_year text not null default '2026/2027',
  school_tagline text not null default 'Sistem Ujian Berbasis Komputer (Moes CBT)',
  school_logo_url text not null default '',
  dinas_logo_url text not null default '',
  anti_cheat_enabled boolean not null default true,
  require_fullscreen boolean not null default true,
  detect_tab_switch boolean not null default true,
  block_copy_paste boolean not null default true,
  max_violations int not null default 3 check (max_violations >= 1),
  show_score_to_student boolean not null default true,
  restrict_exam_browser boolean not null default false,
  allowed_browser_agents text not null default 'SafeExamBrowser, SEB, ExamBrowser',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.school_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists trg_school_settings_updated_at on public.school_settings;
create trigger trg_school_settings_updated_at
  before update on public.school_settings
  for each row execute function public.set_updated_at();

-- 2.4 Students (Bulk import friendly; PIN hashed + encrypted at rest)
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  nis text unique not null,
  full_name text not null,
  class_name text not null,
  exam_room text not null default '',
  access_code_hash text not null,
  access_code_enc bytea not null,
  is_active boolean not null default true,
  active_session_token text,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_students_class_name_full_name
  on public.students (class_name, full_name);
create index if not exists idx_students_exam_room_class_name
  on public.students (exam_room, class_name);
create index if not exists idx_students_is_active
  on public.students (is_active);
create index if not exists idx_students_nis_lower
  on public.students (lower(trim(nis)));

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- 2.5 Exams
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.staff_profiles(id) on delete set null,
  title text not null,
  subject text not null,
  target_class text not null default 'Semua',
  description text not null default '',
  duration_minutes int not null default 60 check (duration_minutes >= 0),
  token text not null,
  is_token_active boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'active', 'closed')),
  shuffle_questions boolean not null default false,
  shuffle_options boolean not null default false,
  max_violations int not null default 3 check (max_violations >= 1),
  show_result boolean not null default true,
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_schedule check (end_at is null or start_at is null or end_at > start_at)
);

create index if not exists idx_exams_status_schedule
  on public.exams (status, start_at, end_at);
create index if not exists idx_exams_created_at_desc
  on public.exams (created_at desc);
create index if not exists idx_exams_created_by
  on public.exams (created_by);

drop trigger if exists trg_exams_updated_at on public.exams;
create trigger trg_exams_updated_at
  before update on public.exams
  for each row execute function public.set_updated_at();

-- 2.6 Questions (Media URLs stored via Supabase Storage, never Base64)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_type text not null default 'single_choice'
    check (question_type in ('single_choice', 'multiple_choice', 'short_answer', 'essay', 'essay_no_input')),
  question_text text not null,
  question_image_url text not null default '',
  option_a text not null default '',
  option_b text not null default '',
  option_c text not null default '',
  option_d text not null default '',
  option_e text not null default '',
  option_a_image_url text not null default '',
  option_b_image_url text not null default '',
  option_c_image_url text not null default '',
  option_d_image_url text not null default '',
  option_e_image_url text not null default '',
  correct_option text not null default '',
  weight numeric not null default 1 check (weight > 0),
  order_index int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_questions_exam_order
  on public.questions (exam_id, order_index, created_at);

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

-- 2.7 Exam Attempts (Deterministic shuffle_seed & unique per student+exam)
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'disqualified')),
  answers jsonb not null default '{}'::jsonb,
  manual_scores jsonb not null default '{}'::jsonb,
  shuffle_seed int not null default floor(random() * 2147483647)::int,
  score numeric not null default 0,
  correct_count int not null default 0,
  total_questions int not null default 0,
  violation_count int not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (exam_id, student_id)
);

create index if not exists idx_exam_attempts_exam_status_submitted
  on public.exam_attempts (exam_id, status, submitted_at desc);
create index if not exists idx_exam_attempts_student_exam
  on public.exam_attempts (student_id, exam_id);

drop trigger if exists trg_exam_attempts_updated_at on public.exam_attempts;
create trigger trg_exam_attempts_updated_at
  before update on public.exam_attempts
  for each row execute function public.set_updated_at();

-- 2.8 Violations (Realtime-enabled audit log)
create table if not exists public.violations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  violation_type text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_violations_exam_created_desc
  on public.violations (exam_id, created_at desc);
create index if not exists idx_violations_attempt_id
  on public.violations (attempt_id);
create index if not exists idx_violations_student_id
  on public.violations (student_id);
create index if not exists idx_violations_created_desc
  on public.violations (created_at desc);

-- ============================================================================
-- 3. RBAC HELPERS & ROW LEVEL SECURITY (RLS)
-- ============================================================================

create or replace function public.current_staff_role()
returns text
language sql
security definer
stable
set search_path = public, extensions
as $$
  select role
  from public.staff_profiles
  where id = auth.uid()
    and is_active = true
  limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public, extensions
as $$
  select public.current_staff_role() = 'admin';
$$;

create or replace function public.is_staff()
returns boolean
language sql
security definer
stable
set search_path = public, extensions
as $$
  select public.current_staff_role() in ('admin', 'operator');
$$;

alter table public.app_secrets enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.school_settings enable row level security;
alter table public.students enable row level security;
alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.violations enable row level security;
revoke all on table public.app_secrets from public, anon, authenticated;

-- app_secrets: locked down completely
drop policy if exists "Deny all app_secrets" on public.app_secrets;
create policy "Deny all app_secrets" on public.app_secrets
  for all using (false) with check (false);

-- staff_profiles: staff can read own profile; admin manages writes
drop policy if exists "Staff read own profile" on public.staff_profiles;
create policy "Staff read own profile" on public.staff_profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "Admin manage staff_profiles" on public.staff_profiles;
drop policy if exists "Admin insert staff_profiles" on public.staff_profiles;
create policy "Admin insert staff_profiles" on public.staff_profiles
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admin update staff_profiles" on public.staff_profiles;
create policy "Admin update staff_profiles" on public.staff_profiles
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin delete staff_profiles" on public.staff_profiles;
create policy "Admin delete staff_profiles" on public.staff_profiles
  for delete to authenticated
  using (public.is_admin());

-- school_settings: public read, admin writes
drop policy if exists "Public read school_settings" on public.school_settings;
create policy "Public read school_settings" on public.school_settings
  for select using (true);

drop policy if exists "Admin manage school_settings" on public.school_settings;
drop policy if exists "Admin insert school_settings" on public.school_settings;
create policy "Admin insert school_settings" on public.school_settings
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admin update school_settings" on public.school_settings;
create policy "Admin update school_settings" on public.school_settings
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin delete school_settings" on public.school_settings;
create policy "Admin delete school_settings" on public.school_settings
  for delete to authenticated
  using (public.is_admin());

-- students: staff read (admin & operator), admin write
drop policy if exists "Staff read students" on public.students;
create policy "Staff read students" on public.students
  for select to authenticated
  using (public.is_staff());

drop policy if exists "Admin insert students" on public.students;
create policy "Admin insert students" on public.students
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admin update students" on public.students;
create policy "Admin update students" on public.students
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin delete students" on public.students;
create policy "Admin delete students" on public.students
  for delete to authenticated
  using (public.is_admin());

-- exams: staff read, admin write
drop policy if exists "Staff read exams" on public.exams;
create policy "Staff read exams" on public.exams
  for select to authenticated
  using (public.is_staff());

drop policy if exists "Admin insert exams" on public.exams;
create policy "Admin insert exams" on public.exams
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admin update exams" on public.exams;
create policy "Admin update exams" on public.exams
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin delete exams" on public.exams;
create policy "Admin delete exams" on public.exams
  for delete to authenticated
  using (public.is_admin());

-- questions: admin only (protects correct_option from operators & anon)
drop policy if exists "Admin manage questions" on public.questions;
create policy "Admin manage questions" on public.questions
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- exam_attempts: staff read, admin write
drop policy if exists "Staff read exam_attempts" on public.exam_attempts;
create policy "Staff read exam_attempts" on public.exam_attempts
  for select to authenticated
  using (public.is_staff());

drop policy if exists "Admin insert exam_attempts" on public.exam_attempts;
create policy "Admin insert exam_attempts" on public.exam_attempts
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admin update exam_attempts" on public.exam_attempts;
create policy "Admin update exam_attempts" on public.exam_attempts
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin delete exam_attempts" on public.exam_attempts;
create policy "Admin delete exam_attempts" on public.exam_attempts
  for delete to authenticated
  using (public.is_admin());

-- violations: staff read, admin delete
drop policy if exists "Staff read violations" on public.violations;
create policy "Staff read violations" on public.violations
  for select to authenticated
  using (public.is_staff());

drop policy if exists "Admin delete violations" on public.violations;
create policy "Admin delete violations" on public.violations
  for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- 4. SUPABASE STORAGE BUCKET (cbt-media) & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cbt-media',
  'cbt-media',
  true,
  2097152,
  array['image/webp', 'image/png', 'image/jpeg', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read cbt-media" on storage.objects;
create policy "Public read cbt-media" on storage.objects
  for select
  using (bucket_id = 'cbt-media');

drop policy if exists "Admin insert cbt-media" on storage.objects;
create policy "Admin insert cbt-media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cbt-media' and public.is_admin());

drop policy if exists "Admin update cbt-media" on storage.objects;
create policy "Admin update cbt-media" on storage.objects
  for update to authenticated
  using (bucket_id = 'cbt-media' and public.is_admin())
  with check (bucket_id = 'cbt-media' and public.is_admin());

drop policy if exists "Admin delete cbt-media" on storage.objects;
create policy "Admin delete cbt-media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cbt-media' and public.is_admin());

-- ============================================================================
-- 5. SECURITY DEFINER RPC FUNCTIONS
-- ============================================================================

-- 5.1 Internal helper: validate active student + 1-device session token
create or replace function public._assert_student_session(
  p_student_id uuid,
  p_session_token text
)
returns public.students
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
begin
  if p_student_id is null or nullif(trim(coalesce(p_session_token, '')), '') is null then
    raise exception 'SESSION_INVALID: Token sesi siswa wajib disertakan.';
  end if;

  select * into v_student
  from public.students
  where id = p_student_id
    and is_active = true;

  if not found then
    raise exception 'SESSION_INVALID: Akun siswa tidak ditemukan atau dinonaktifkan.';
  end if;

  if v_student.active_session_token is null or v_student.active_session_token <> p_session_token then
    raise exception 'SESSION_INVALID: Sesi perangkat tidak valid atau telah direset oleh admin.';
  end if;

  return v_student;
end;
$$;

-- 5.2 Student Login (1 active device lock + bcrypt PIN verification)
create or replace function public.verify_student_login(
  p_nis text,
  p_pin text,
  p_device_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_token text;
begin
  select * into v_student
  from public.students
  where lower(trim(nis)) = lower(trim(coalesce(p_nis, '')))
    and is_active = true
  limit 1;

  if not found or v_student.access_code_hash <> crypt(trim(coalesce(p_pin, '')), v_student.access_code_hash) then
    raise exception 'NIS atau PIN salah, atau akun dinonaktifkan.';
  end if;

  if v_student.active_session_token is not null then
    if p_device_token is not null and v_student.active_session_token = p_device_token then
      v_token := v_student.active_session_token;
    else
      raise exception 'Akun ini sedang aktif di perangkat lain. Hubungi pengawas/admin untuk reset perangkat.';
    end if;
  else
    v_token := encode(gen_random_bytes(24), 'hex');
    update public.students
    set active_session_token = v_token,
        last_login_at = now()
    where id = v_student.id;
  end if;

  return jsonb_build_object(
    'id', v_student.id,
    'nis', v_student.nis,
    'full_name', v_student.full_name,
    'class_name', v_student.class_name,
    'exam_room', coalesce(v_student.exam_room, ''),
    'session_token', v_token
  );
end;
$$;

-- 5.3 Student Logout (releases 1-device lock)
create or replace function public.logout_student_session(
  p_student_id uuid,
  p_session_token text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.students
  set active_session_token = null
  where id = p_student_id
    and active_session_token = p_session_token;

  return found;
end;
$$;

-- 5.4 Get Active Exams for Student (validates session token; never leaks exam token)
create or replace function public.get_student_exams(
  p_student_id uuid,
  p_session_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_result jsonb;
begin
  v_student := public._assert_student_session(p_student_id, p_session_token);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'title', e.title,
      'subject', e.subject,
      'target_class', e.target_class,
      'description', e.description,
      'duration_minutes', e.duration_minutes,
      'is_token_active', e.is_token_active,
      'status', e.status,
      'max_violations', e.max_violations,
      'show_result', e.show_result,
      'start_at', e.start_at,
      'end_at', e.end_at,
      'question_count', (select count(*) from public.questions q where q.exam_id = e.id),
      'attempt', case when a.id is not null then jsonb_build_object(
        'id', a.id,
        'status', a.status,
        'score', case when e.show_result then a.score else null end,
        'correct_count', case when e.show_result then a.correct_count else null end,
        'total_questions', a.total_questions,
        'violation_count', a.violation_count,
        'started_at', a.started_at,
        'submitted_at', a.submitted_at
      ) else null end
    ) order by e.created_at desc
  ), '[]'::jsonb)
  into v_result
  from public.exams e
  left join public.exam_attempts a on a.exam_id = e.id and a.student_id = v_student.id
  where e.status = 'active'
    and (e.start_at is null or now() >= e.start_at)
    and (e.end_at is null or now() <= e.end_at)
    and (
      lower(trim(e.target_class)) = 'semua'
      or exists (
        select 1
        from unnest(string_to_array(e.target_class, ',')) as tc
        where lower(trim(tc)) = lower(trim(v_student.class_name))
      )
    );

  return v_result;
end;
$$;

-- 5.5 Start or Resume Exam (validates session, class, schedule, token; omits correct_option)
create or replace function public.start_or_resume_exam(
  p_student_id uuid,
  p_session_token text,
  p_exam_id uuid,
  p_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_exam public.exams%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_questions jsonb;
  v_settings public.school_settings%rowtype;
begin
  v_student := public._assert_student_session(p_student_id, p_session_token);

  select * into v_exam from public.exams where id = p_exam_id;
  if not found then
    raise exception 'Ujian tidak ditemukan.';
  end if;

  if v_exam.status <> 'active' then
    raise exception 'Ujian saat ini tidak aktif.';
  end if;

  if v_exam.start_at is not null and now() < v_exam.start_at then
    raise exception 'Ujian belum dimulai sesuai jadwal.';
  end if;

  if v_exam.end_at is not null and now() > v_exam.end_at then
    raise exception 'Waktu jadwal ujian sudah berakhir.';
  end if;

  if lower(trim(v_exam.target_class)) <> 'semua' and not exists (
    select 1
    from unnest(string_to_array(v_exam.target_class, ',')) as tc
    where lower(trim(tc)) = lower(trim(v_student.class_name))
  ) then
    raise exception 'Ujian ini tidak ditujukan untuk kelas Anda.';
  end if;

  select * into v_attempt
  from public.exam_attempts
  where exam_id = p_exam_id and student_id = v_student.id;

  if found then
    if v_attempt.status <> 'in_progress' then
      raise exception 'Anda sudah menyelesaikan atau terkunci pada ujian ini.';
    end if;
  else
    if v_exam.is_token_active then
      if p_token is null or upper(trim(p_token)) <> upper(trim(v_exam.token)) then
        raise exception 'Token ujian salah! Periksa kembali token dari pengawas/admin.';
      end if;
    end if;

    insert into public.exam_attempts (exam_id, student_id, status, answers)
    values (p_exam_id, v_student.id, 'in_progress', '{}'::jsonb)
    on conflict (exam_id, student_id) do nothing;

    select * into v_attempt
    from public.exam_attempts
    where exam_id = p_exam_id and student_id = v_student.id;

    if v_attempt.status <> 'in_progress' then
      raise exception 'Anda sudah menyelesaikan atau terkunci pada ujian ini.';
    end if;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'question_type', q.question_type,
      'question_text', q.question_text,
      'question_image_url', q.question_image_url,
      'option_a', q.option_a,
      'option_b', q.option_b,
      'option_c', q.option_c,
      'option_d', q.option_d,
      'option_e', q.option_e,
      'option_a_image_url', q.option_a_image_url,
      'option_b_image_url', q.option_b_image_url,
      'option_c_image_url', q.option_c_image_url,
      'option_d_image_url', q.option_d_image_url,
      'option_e_image_url', q.option_e_image_url,
      'weight', q.weight,
      'order_index', q.order_index
    ) order by q.order_index asc, q.created_at asc
  ), '[]'::jsonb)
  into v_questions
  from public.questions q
  where q.exam_id = p_exam_id;

  select * into v_settings from public.school_settings where id = 1;

  return jsonb_build_object(
    'server_now', now(),
    'attempt', jsonb_build_object(
      'id', v_attempt.id,
      'status', v_attempt.status,
      'answers', v_attempt.answers,
      'violation_count', v_attempt.violation_count,
      'shuffle_seed', v_attempt.shuffle_seed,
      'started_at', v_attempt.started_at
    ),
    'exam', jsonb_build_object(
      'id', v_exam.id,
      'title', v_exam.title,
      'subject', v_exam.subject,
      'duration_minutes', v_exam.duration_minutes,
      'shuffle_questions', v_exam.shuffle_questions,
      'shuffle_options', v_exam.shuffle_options,
      'max_violations', v_exam.max_violations,
      'show_result', v_exam.show_result
    ),
    'settings', jsonb_build_object(
      'anti_cheat_enabled', v_settings.anti_cheat_enabled,
      'require_fullscreen', v_settings.anti_cheat_enabled and v_settings.require_fullscreen,
      'detect_tab_switch', v_settings.anti_cheat_enabled and v_settings.detect_tab_switch,
      'block_copy_paste', v_settings.anti_cheat_enabled and v_settings.block_copy_paste
    ),
    'questions', v_questions
  );
end;
$$;

-- 5.6 Save Student Answers (validates session + server-side deadline + 1 min grace)
create or replace function public.save_student_answer(
  p_attempt_id uuid,
  p_student_id uuid,
  p_session_token text,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
begin
  v_student := public._assert_student_session(p_student_id, p_session_token);

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and student_id = v_student.id;

  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;

  if v_attempt.status <> 'in_progress' then
    raise exception 'Ujian sudah dikumpulkan atau dikunci.';
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  if v_exam.duration_minutes > 0
     and now() > v_attempt.started_at + make_interval(mins => v_exam.duration_minutes) + interval '1 minute' then
    raise exception 'TIME_EXPIRED: Batas waktu pengerjaan ujian telah berakhir.';
  end if;

  if v_exam.end_at is not null and now() > v_exam.end_at + interval '1 minute' then
    raise exception 'TIME_EXPIRED: Jadwal ujian telah berakhir.';
  end if;

  update public.exam_attempts
  set answers = coalesce(p_answers, '{}'::jsonb)
  where id = v_attempt.id
    and status = 'in_progress';

  return jsonb_build_object('saved', true, 'server_now', now());
end;
$$;

-- 5.7 Submit & Grade Exam Attempt (idempotent + enforces server deadline + 2 min grace)
create or replace function public.submit_exam_attempt(
  p_attempt_id uuid,
  p_student_id uuid,
  p_session_token text,
  p_answers jsonb default null,
  p_status text default 'submitted'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_final_answers jsonb;
  v_total_weight numeric := 0;
  v_earned_weight numeric := 0;
  v_correct_count int := 0;
  v_total_questions int := 0;
  v_score numeric := 0;
  v_final_status text;
  v_is_expired boolean := false;
  q_rec record;
  v_student_ans text;
begin
  v_student := public._assert_student_session(p_student_id, p_session_token);

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and student_id = v_student.id;

  if not found then
    raise exception 'Sesi ujian tidak ditemukan.';
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  if v_attempt.status <> 'in_progress' then
    return jsonb_build_object(
      'status', v_attempt.status,
      'score', case when v_exam.show_result then v_attempt.score else null end,
      'correct_count', case when v_exam.show_result then v_attempt.correct_count else null end,
      'total_questions', v_attempt.total_questions,
      'show_result', v_exam.show_result
    );
  end if;

  if (v_exam.duration_minutes > 0 and now() > v_attempt.started_at + make_interval(mins => v_exam.duration_minutes) + interval '2 minutes')
     or (v_exam.end_at is not null and now() > v_exam.end_at + interval '2 minutes') then
    v_is_expired := true;
  end if;

  -- Ignore late client payload if server deadline already passed
  if v_is_expired then
    v_final_answers := coalesce(v_attempt.answers, '{}'::jsonb);
  else
    v_final_answers := coalesce(p_answers, v_attempt.answers, '{}'::jsonb);
  end if;

  v_final_status := case when p_status = 'disqualified' then 'disqualified' else 'submitted' end;

  for q_rec in
    select id, question_type, correct_option, weight
    from public.questions
    where exam_id = v_attempt.exam_id
  loop
    v_total_questions := v_total_questions + 1;
    v_student_ans := coalesce(v_final_answers ->> q_rec.id::text, '');

    if q_rec.question_type in ('essay', 'essay_no_input') then
      continue;
    end if;

    v_total_weight := v_total_weight + q_rec.weight;

    if q_rec.question_type = 'multiple_choice' then
      if (
        select string_agg(x, ',' order by x)
        from unnest(string_to_array(replace(upper(v_student_ans), ' ', ''), ',')) as x
        where x <> ''
      ) = (
        select string_agg(x, ',' order by x)
        from unnest(string_to_array(replace(upper(q_rec.correct_option), ' ', ''), ',')) as x
        where x <> ''
      ) then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    elsif q_rec.question_type = 'short_answer' then
      if lower(trim(v_student_ans)) = lower(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    else
      if upper(trim(v_student_ans)) = upper(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    end if;
  end loop;

  if v_total_weight > 0 then
    v_score := round((v_earned_weight / v_total_weight) * 100, 2);
  else
    v_score := 0;
  end if;

  update public.exam_attempts
  set answers = v_final_answers,
      status = v_final_status,
      score = v_score,
      correct_count = v_correct_count,
      total_questions = v_total_questions,
      submitted_at = now()
  where id = v_attempt.id;

  return jsonb_build_object(
    'status', v_final_status,
    'score', case when v_exam.show_result then v_score else null end,
    'correct_count', case when v_exam.show_result then v_correct_count else null end,
    'total_questions', v_total_questions,
    'show_result', v_exam.show_result,
    'expired_fallback', v_is_expired
  );
end;
$$;

-- 5.8 Log Anti-Cheat Violation (validates session; syncs latest answers on auto-disqualify)
create or replace function public.log_exam_violation(
  p_attempt_id uuid,
  p_student_id uuid,
  p_session_token text,
  p_violation_type text,
  p_details text default '',
  p_latest_answers jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_student public.students%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_new_count int;
  v_auto_submitted boolean := false;
  v_answers_to_lock jsonb;
begin
  v_student := public._assert_student_session(p_student_id, p_session_token);

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id and student_id = v_student.id;

  if not found or v_attempt.status <> 'in_progress' then
    return jsonb_build_object('ignored', true);
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  insert into public.violations (attempt_id, exam_id, student_id, violation_type, details)
  values (v_attempt.id, v_attempt.exam_id, v_student.id, p_violation_type, coalesce(p_details, ''));

  update public.exam_attempts
  set violation_count = violation_count + 1
  where id = v_attempt.id
  returning violation_count into v_new_count;

  if v_new_count >= v_exam.max_violations then
    if (v_exam.duration_minutes > 0 and now() > v_attempt.started_at + make_interval(mins => v_exam.duration_minutes) + interval '2 minutes')
       or (v_exam.end_at is not null and now() > v_exam.end_at + interval '2 minutes') then
      v_answers_to_lock := v_attempt.answers;
    else
      v_answers_to_lock := coalesce(p_latest_answers, v_attempt.answers);
    end if;

    perform public.submit_exam_attempt(v_attempt.id, v_student.id, p_session_token, v_answers_to_lock, 'disqualified');
    v_auto_submitted := true;
  end if;

  return jsonb_build_object(
    'violation_count', v_new_count,
    'max_violations', v_exam.max_violations,
    'auto_submitted', v_auto_submitted
  );
end;
$$;

-- 5.9 Staff Reset Device Lock (single or bulk by class/room)
create or replace function public.staff_reset_device_lock(
  p_student_id uuid default null,
  p_class_name text default null,
  p_exam_room text default null
)
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int := 0;
begin
  if not public.is_staff() then
    raise exception 'Akses ditolak: hanya admin atau operator.';
  end if;

  if p_student_id is not null then
    update public.students
    set active_session_token = null
    where id = p_student_id
      and active_session_token is not null;
    get diagnostics v_count = row_count;
  elsif p_class_name is not null or p_exam_room is not null then
    update public.students
    set active_session_token = null
    where active_session_token is not null
      and (p_class_name is null or lower(trim(class_name)) = lower(trim(p_class_name)))
      and (p_exam_room is null or lower(trim(exam_room)) = lower(trim(p_exam_room)));
    get diagnostics v_count = row_count;
  else
    raise exception 'Parameter target reset perangkat wajib diisi.';
  end if;

  return v_count;
end;
$$;

-- 5.10 Staff Get Student Cards (decrypts PIN for Kartu Peserta A4 printing)
create or replace function public.staff_get_student_cards(
  p_class_name text default null,
  p_exam_room text default null,
  p_search text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_result jsonb;
begin
  if not public.is_staff() then
    raise exception 'Akses ditolak: hanya admin atau operator.';
  end if;

  select value into v_key from public.app_secrets where key = 'student_pin_key';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'nis', s.nis,
      'full_name', s.full_name,
      'class_name', s.class_name,
      'exam_room', s.exam_room,
      'pin', pgp_sym_decrypt(s.access_code_enc, v_key),
      'is_active', s.is_active
    ) order by s.class_name asc, s.full_name asc
  ), '[]'::jsonb)
  into v_result
  from public.students s
  where (p_class_name is null or trim(p_class_name) = '' or lower(trim(s.class_name)) = lower(trim(p_class_name)))
    and (p_exam_room is null or trim(p_exam_room) = '' or lower(trim(s.exam_room)) = lower(trim(p_exam_room)))
    and (
      p_search is null or trim(p_search) = ''
      or s.nis ilike '%' || trim(p_search) || '%'
      or s.full_name ilike '%' || trim(p_search) || '%'
    );

  return v_result;
end;
$$;

-- 5.11 Admin Upsert Student (hashes + encrypts PIN)
create or replace function public.admin_upsert_student(
  p_id uuid default null,
  p_nis text default null,
  p_full_name text default null,
  p_class_name text default null,
  p_exam_room text default '',
  p_pin text default null,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_row public.students%rowtype;
  v_clean_pin text := nullif(trim(coalesce(p_pin, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  if nullif(trim(coalesce(p_nis, '')), '') is null or nullif(trim(coalesce(p_full_name, '')), '') is null or nullif(trim(coalesce(p_class_name, '')), '') is null then
    raise exception 'NIS, Nama Lengkap, dan Kelas wajib diisi.';
  end if;

  select value into v_key from public.app_secrets where key = 'student_pin_key';

  if p_id is null then
    if v_clean_pin is null then
      raise exception 'PIN siswa wajib diisi untuk siswa baru.';
    end if;

    insert into public.students (nis, full_name, class_name, exam_room, access_code_hash, access_code_enc, is_active)
    values (
      trim(p_nis),
      trim(p_full_name),
      trim(p_class_name),
      coalesce(trim(p_exam_room), ''),
      crypt(v_clean_pin, gen_salt('bf')),
      pgp_sym_encrypt(v_clean_pin, v_key),
      coalesce(p_is_active, true)
    )
    returning * into v_row;
  else
    update public.students
    set nis = trim(p_nis),
        full_name = trim(p_full_name),
        class_name = trim(p_class_name),
        exam_room = coalesce(trim(p_exam_room), ''),
        is_active = coalesce(p_is_active, true),
        access_code_hash = case when v_clean_pin is not null then crypt(v_clean_pin, gen_salt('bf')) else access_code_hash end,
        access_code_enc = case when v_clean_pin is not null then pgp_sym_encrypt(v_clean_pin, v_key) else access_code_enc end
    where id = p_id
    returning * into v_row;

    if not found then
      raise exception 'Siswa tidak ditemukan.';
    end if;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'nis', v_row.nis,
    'full_name', v_row.full_name,
    'class_name', v_row.class_name,
    'exam_room', v_row.exam_room,
    'is_active', v_row.is_active
  );
end;
$$;

-- 5.12 Admin Batch Import Students from Excel
create or replace function public.admin_import_students(
  p_students jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_item jsonb;
  v_inserted int := 0;
  v_updated int := 0;
  v_nis text;
  v_name text;
  v_class text;
  v_room text;
  v_pin text;
  v_active boolean;
  v_exists boolean;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  if p_students is null or jsonb_typeof(p_students) <> 'array' then
    raise exception 'Data siswa harus berupa array JSON.';
  end if;

  select value into v_key from public.app_secrets where key = 'student_pin_key';

  for v_item in select * from jsonb_array_elements(p_students)
  loop
    v_nis := nullif(trim(coalesce(v_item ->> 'nis', '')), '');
    v_name := nullif(trim(coalesce(v_item ->> 'full_name', '')), '');
    v_class := nullif(trim(coalesce(v_item ->> 'class_name', '')), '');
    v_room := coalesce(trim(v_item ->> 'exam_room'), '');
    v_pin := coalesce(nullif(trim(coalesce(v_item ->> 'pin', '')), ''), '123456');
    v_active := coalesce((v_item ->> 'is_active')::boolean, true);

    if v_nis is null or v_name is null or v_class is null then
      continue;
    end if;

    select exists(select 1 from public.students where nis = v_nis) into v_exists;

    insert into public.students (nis, full_name, class_name, exam_room, access_code_hash, access_code_enc, is_active)
    values (
      v_nis,
      v_name,
      v_class,
      v_room,
      crypt(v_pin, gen_salt('bf')),
      pgp_sym_encrypt(v_pin, v_key),
      v_active
    )
    on conflict (nis) do update
    set full_name = excluded.full_name,
        class_name = excluded.class_name,
        exam_room = excluded.exam_room,
        access_code_hash = excluded.access_code_hash,
        access_code_enc = excluded.access_code_enc,
        is_active = excluded.is_active;

    if v_exists then
      v_updated := v_updated + 1;
    else
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated);
end;
$$;

-- 5.13 Admin Manual Essay Grading
create or replace function public.admin_grade_essay_scores(
  p_attempt_id uuid,
  p_manual_scores jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_attempt public.exam_attempts%rowtype;
  v_total_weight numeric := 0;
  v_earned_weight numeric := 0;
  v_correct_count int := 0;
  v_total_questions int := 0;
  v_score numeric := 0;
  q_rec record;
  v_student_ans text;
  v_essay_val numeric;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found then
    raise exception 'Data pengerjaan tidak ditemukan.';
  end if;

  for q_rec in
    select id, question_type, correct_option, weight
    from public.questions
    where exam_id = v_attempt.exam_id
  loop
    v_total_questions := v_total_questions + 1;
    v_total_weight := v_total_weight + q_rec.weight;
    v_student_ans := coalesce(v_attempt.answers ->> q_rec.id::text, '');

    if q_rec.question_type in ('essay', 'essay_no_input') then
      v_essay_val := greatest(0, least(q_rec.weight, coalesce((p_manual_scores ->> q_rec.id::text)::numeric, 0)));
      v_earned_weight := v_earned_weight + v_essay_val;
      if v_essay_val >= q_rec.weight then
        v_correct_count := v_correct_count + 1;
      end if;
    elsif q_rec.question_type = 'multiple_choice' then
      if (
        select string_agg(x, ',' order by x)
        from unnest(string_to_array(replace(upper(v_student_ans), ' ', ''), ',')) as x
        where x <> ''
      ) = (
        select string_agg(x, ',' order by x)
        from unnest(string_to_array(replace(upper(q_rec.correct_option), ' ', ''), ',')) as x
        where x <> ''
      ) then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    elsif q_rec.question_type = 'short_answer' then
      if lower(trim(v_student_ans)) = lower(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    else
      if upper(trim(v_student_ans)) = upper(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
        v_correct_count := v_correct_count + 1;
        v_earned_weight := v_earned_weight + q_rec.weight;
      end if;
    end if;
  end loop;

  if v_total_weight > 0 then
    v_score := round((v_earned_weight / v_total_weight) * 100, 2);
  end if;

  update public.exam_attempts
  set manual_scores = coalesce(p_manual_scores, '{}'::jsonb),
      score = v_score,
      correct_count = v_correct_count,
      total_questions = v_total_questions
  where id = p_attempt_id;

  return jsonb_build_object(
    'score', v_score,
    'correct_count', v_correct_count,
    'total_questions', v_total_questions
  );
end;
$$;

-- 5.14 Staff Overview Stats (SQL aggregate bypassing 1,000-row PostgREST cap)
create or replace function public.admin_get_overview_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_total_students int;
  v_active_students int;
  v_locked_devices int;
  v_active_exams int;
  v_total_exams int;
  v_in_progress int;
  v_submitted int;
  v_disqualified int;
  v_avg_score numeric;
  v_total_violations int;
  v_recent_violations jsonb;
begin
  if not public.is_staff() then
    raise exception 'Akses ditolak: hanya admin atau operator.';
  end if;

  select
    count(*),
    count(*) filter (where is_active),
    count(*) filter (where active_session_token is not null)
  into v_total_students, v_active_students, v_locked_devices
  from public.students;

  select
    count(*),
    count(*) filter (where status = 'active')
  into v_total_exams, v_active_exams
  from public.exams;

  select
    count(*) filter (where status = 'in_progress'),
    count(*) filter (where status = 'submitted'),
    count(*) filter (where status = 'disqualified'),
    coalesce(round(avg(score) filter (where status <> 'in_progress'), 2), 0)
  into v_in_progress, v_submitted, v_disqualified, v_avg_score
  from public.exam_attempts;

  select count(*) into v_total_violations from public.violations;

  select coalesce(jsonb_agg(row_data), '[]'::jsonb)
  into v_recent_violations
  from (
    select jsonb_build_object(
      'id', v.id,
      'violation_type', v.violation_type,
      'details', v.details,
      'created_at', v.created_at,
      'student_name', s.full_name,
      'class_name', s.class_name,
      'exam_title', e.title
    ) as row_data
    from public.violations v
    join public.students s on s.id = v.student_id
    join public.exams e on e.id = v.exam_id
    order by v.created_at desc
    limit 20
  ) sub;

  return jsonb_build_object(
    'total_students', v_total_students,
    'active_students', v_active_students,
    'locked_devices', v_locked_devices,
    'total_exams', v_total_exams,
    'active_exams', v_active_exams,
    'attempts_in_progress', v_in_progress,
    'attempts_submitted', v_submitted,
    'attempts_disqualified', v_disqualified,
    'avg_score', v_avg_score,
    'total_violations', v_total_violations,
    'recent_violations', v_recent_violations
  );
end;
$$;

-- 5.15 Staff Item Analysis (server-side aggregation across >1,000 attempts)
create or replace function public.admin_get_item_analysis(
  p_exam_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_total_attempts int;
  v_items jsonb;
begin
  if not public.is_staff() then
    raise exception 'Akses ditolak: hanya admin atau operator.';
  end if;

  select count(*)
  into v_total_attempts
  from public.exam_attempts
  where exam_id = p_exam_id
    and status <> 'in_progress';

  select coalesce(jsonb_agg(item_obj order by order_index asc, created_at asc), '[]'::jsonb)
  into v_items
  from (
    select
      q.order_index,
      q.created_at,
      jsonb_build_object(
        'question_id', q.id,
        'order_index', q.order_index,
        'question_type', q.question_type,
        'question_text', q.question_text,
        'correct_option', q.correct_option,
        'weight', q.weight,
        'total_attempts', v_total_attempts,
        'answered_count', count(a.id) filter (where nullif(trim(coalesce(a.answers ->> q.id::text, '')), '') is not null),
        'correct_count', count(a.id) filter (
          where case
            when q.question_type = 'single_choice' then
              upper(trim(coalesce(a.answers ->> q.id::text, ''))) = upper(trim(q.correct_option))
              and trim(coalesce(a.answers ->> q.id::text, '')) <> ''
            when q.question_type = 'short_answer' then
              lower(trim(coalesce(a.answers ->> q.id::text, ''))) = lower(trim(q.correct_option))
              and trim(coalesce(a.answers ->> q.id::text, '')) <> ''
            when q.question_type = 'multiple_choice' then
              (
                select string_agg(x, ',' order by x)
                from unnest(string_to_array(replace(upper(coalesce(a.answers ->> q.id::text, '')), ' ', ''), ',')) as x
                where x <> ''
              ) = (
                select string_agg(x, ',' order by x)
                from unnest(string_to_array(replace(upper(q.correct_option), ' ', ''), ',')) as x
                where x <> ''
              )
            else
              coalesce((a.manual_scores ->> q.id::text)::numeric, 0) >= q.weight
          end
        ),
        'option_counts', jsonb_build_object(
          'A', count(a.id) filter (where upper(coalesce(a.answers ->> q.id::text, '')) ~ '(^|,\s*)A(\s*,|$)'),
          'B', count(a.id) filter (where upper(coalesce(a.answers ->> q.id::text, '')) ~ '(^|,\s*)B(\s*,|$)'),
          'C', count(a.id) filter (where upper(coalesce(a.answers ->> q.id::text, '')) ~ '(^|,\s*)C(\s*,|$)'),
          'D', count(a.id) filter (where upper(coalesce(a.answers ->> q.id::text, '')) ~ '(^|,\s*)D(\s*,|$)'),
          'E', count(a.id) filter (where upper(coalesce(a.answers ->> q.id::text, '')) ~ '(^|,\s*)E(\s*,|$)')
        )
      ) as item_obj
    from public.questions q
    left join public.exam_attempts a
      on a.exam_id = q.exam_id
     and a.status <> 'in_progress'
    where q.exam_id = p_exam_id
    group by q.id
  ) sub;

  return jsonb_build_object(
    'exam_id', p_exam_id,
    'total_attempts', v_total_attempts,
    'items', v_items
  );
end;
$$;

-- 5.16 Admin Toggle Staff Active Status (prevents self-deactivation)
create or replace function public.admin_toggle_staff(
  p_staff_id uuid,
  p_is_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  if p_staff_id = auth.uid() and coalesce(p_is_active, false) = false then
    raise exception 'Admin tidak dapat menonaktifkan akunnya sendiri.';
  end if;

  update public.staff_profiles
  set is_active = coalesce(p_is_active, true)
  where id = p_staff_id;

  return found;
end;
$$;

-- 5.17 Admin Update Staff Role (prevents self-demotion)
create or replace function public.admin_update_staff_role(
  p_staff_id uuid,
  p_role text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  if p_role not in ('admin', 'operator') then
    raise exception 'Role tidak valid (harus admin atau operator).';
  end if;

  if p_staff_id = auth.uid() and p_role <> 'admin' then
    raise exception 'Admin tidak dapat menurunkan role akunnya sendiri.';
  end if;

  update public.staff_profiles
  set role = p_role
  where id = p_staff_id;

  return found;
end;
$$;

-- 5.18 Admin Assign Students to Exam Room (bulk)
create or replace function public.admin_assign_students_room(
  p_student_ids uuid[],
  p_exam_room text
)
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int := 0;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  update public.students
  set exam_room = coalesce(trim(p_exam_room), '')
  where id = any(p_student_ids);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 5.19 Optional Scheduled Job: Auto-close expired in_progress attempts
create or replace function public.admin_auto_close_expired_attempts()
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_closed int := 0;
  v_rec record;
  v_total_weight numeric;
  v_earned_weight numeric;
  v_correct_count int;
  v_total_questions int;
  v_score numeric;
  q_rec record;
  v_student_ans text;
begin
  -- Restrict to privileged caller (pg_cron / postgres / service_role) or active admin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Akses ditolak.';
  end if;

  for v_rec in
    select a.id, a.exam_id, a.answers
    from public.exam_attempts a
    join public.exams e on e.id = a.exam_id
    where a.status = 'in_progress'
      and (
        (e.duration_minutes > 0 and now() > a.started_at + make_interval(mins => e.duration_minutes) + interval '2 minutes')
        or (e.end_at is not null and now() > e.end_at + interval '2 minutes')
      )
  loop
    v_total_weight := 0;
    v_earned_weight := 0;
    v_correct_count := 0;
    v_total_questions := 0;

    for q_rec in
      select id, question_type, correct_option, weight
      from public.questions
      where exam_id = v_rec.exam_id
    loop
      v_total_questions := v_total_questions + 1;
      v_student_ans := coalesce(v_rec.answers ->> q_rec.id::text, '');

      if q_rec.question_type in ('essay', 'essay_no_input') then
        continue;
      end if;

      v_total_weight := v_total_weight + q_rec.weight;

      if q_rec.question_type = 'multiple_choice' then
        if (
          select string_agg(x, ',' order by x)
          from unnest(string_to_array(replace(upper(v_student_ans), ' ', ''), ',')) as x
          where x <> ''
        ) = (
          select string_agg(x, ',' order by x)
          from unnest(string_to_array(replace(upper(q_rec.correct_option), ' ', ''), ',')) as x
          where x <> ''
        ) then
          v_correct_count := v_correct_count + 1;
          v_earned_weight := v_earned_weight + q_rec.weight;
        end if;
      elsif q_rec.question_type = 'short_answer' then
        if lower(trim(v_student_ans)) = lower(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
          v_correct_count := v_correct_count + 1;
          v_earned_weight := v_earned_weight + q_rec.weight;
        end if;
      else
        if upper(trim(v_student_ans)) = upper(trim(q_rec.correct_option)) and trim(v_student_ans) <> '' then
          v_correct_count := v_correct_count + 1;
          v_earned_weight := v_earned_weight + q_rec.weight;
        end if;
      end if;
    end loop;

    v_score := case when v_total_weight > 0 then round((v_earned_weight / v_total_weight) * 100, 2) else 0 end;

    update public.exam_attempts
    set status = 'submitted',
        score = v_score,
        correct_count = v_correct_count,
        total_questions = v_total_questions,
        submitted_at = now()
    where id = v_rec.id;

    v_closed := v_closed + 1;
  end loop;

  return v_closed;
end;
$$;

-- ============================================================================
-- 6. RPC GRANTS (LEAST PRIVILEGE)
-- ============================================================================

-- Internal / helper functions
revoke all on function public._assert_student_session(uuid, text) from public, anon, authenticated;

revoke all on function public.current_staff_role() from public, anon;
grant execute on function public.current_staff_role() to authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- Student RPCs (token-verified inside each SECURITY DEFINER function)
revoke all on function public.verify_student_login(text, text, text) from public;
grant execute on function public.verify_student_login(text, text, text) to anon, authenticated;

revoke all on function public.logout_student_session(uuid, text) from public;
grant execute on function public.logout_student_session(uuid, text) to anon, authenticated;

revoke all on function public.get_student_exams(uuid, text) from public;
grant execute on function public.get_student_exams(uuid, text) to anon, authenticated;

revoke all on function public.start_or_resume_exam(uuid, text, uuid, text) from public;
grant execute on function public.start_or_resume_exam(uuid, text, uuid, text) to anon, authenticated;

revoke all on function public.save_student_answer(uuid, uuid, text, jsonb) from public;
grant execute on function public.save_student_answer(uuid, uuid, text, jsonb) to anon, authenticated;

revoke all on function public.submit_exam_attempt(uuid, uuid, text, jsonb, text) from public;
grant execute on function public.submit_exam_attempt(uuid, uuid, text, jsonb, text) to anon, authenticated;

revoke all on function public.log_exam_violation(uuid, uuid, text, text, text, jsonb) from public;
grant execute on function public.log_exam_violation(uuid, uuid, text, text, text, jsonb) to anon, authenticated;

-- Staff / Admin RPCs
revoke all on function public.staff_reset_device_lock(uuid, text, text) from public, anon;
grant execute on function public.staff_reset_device_lock(uuid, text, text) to authenticated;

revoke all on function public.staff_get_student_cards(text, text, text) from public, anon;
grant execute on function public.staff_get_student_cards(text, text, text) to authenticated;

revoke all on function public.admin_upsert_student(uuid, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.admin_upsert_student(uuid, text, text, text, text, text, boolean) to authenticated;

revoke all on function public.admin_import_students(jsonb) from public, anon;
grant execute on function public.admin_import_students(jsonb) to authenticated;

revoke all on function public.admin_grade_essay_scores(uuid, jsonb) from public, anon;
grant execute on function public.admin_grade_essay_scores(uuid, jsonb) to authenticated;

revoke all on function public.admin_get_overview_stats() from public, anon;
grant execute on function public.admin_get_overview_stats() to authenticated;

revoke all on function public.admin_get_item_analysis(uuid) from public, anon;
grant execute on function public.admin_get_item_analysis(uuid) to authenticated;

revoke all on function public.admin_toggle_staff(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_staff(uuid, boolean) to authenticated;

revoke all on function public.admin_update_staff_role(uuid, text) from public, anon;
grant execute on function public.admin_update_staff_role(uuid, text) to authenticated;

revoke all on function public.admin_assign_students_room(uuid[], text) from public, anon;
grant execute on function public.admin_assign_students_room(uuid[], text) to authenticated;

revoke all on function public.admin_auto_close_expired_attempts() from public, anon;
grant execute on function public.admin_auto_close_expired_attempts() to authenticated;

-- ============================================================================
-- 7. REALTIME PUBLICATION (ANTI-LEMOT CONFIGURATION)
-- ============================================================================
-- CATATAN ANTI-LEMOT:
-- Hanya public.violations yang dipublish ke supabase_realtime.
-- public.exam_attempts SENGAJA TIDAK dipublish ke realtime karena ratusan siswa
-- melakukan auto-save bersamaan akan memicu realtime refetch storm pada Dashboard Admin.
-- Dashboard Admin memuat ulang ringkasan & nilai secara ter-throttle/manual.
do $$
begin
  alter publication supabase_realtime add table public.violations;
exception when duplicate_object then null;
end $$;
