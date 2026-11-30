-- ============================================================================
-- MOES CBT - PROCTOR OPS, EXAM DUPLICATION & PG_CRON AUTO-CLOSE
-- ============================================================================

-- 1. Enable pg_cron & schedule auto-close every 5 minutes (idempotent)
create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  if not exists (
    select 1 from cron.job where jobname = 'moes_cbt_auto_close_expired_attempts'
  ) then
    perform cron.schedule(
      'moes_cbt_auto_close_expired_attempts',
      '*/5 * * * *',
      'select public.admin_auto_close_expired_attempts();'
    );
  end if;
end $$;

-- 2. Staff Reopen Attempt (unlock disqualified/submitted attempt + optional extra time)
create or replace function public.staff_reopen_attempt(
  p_attempt_id uuid,
  p_extra_minutes int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_extra int := greatest(0, least(coalesce(p_extra_minutes, 0), 180));
  v_new_started_at timestamptz;
  v_staff_name text;
begin
  if not public.is_staff() then
    raise exception 'Akses ditolak: hanya admin atau operator.';
  end if;

  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found then
    raise exception 'Data pengerjaan ujian tidak ditemukan.';
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;
  if not found then
    raise exception 'Paket ujian tidak ditemukan.';
  end if;

  if v_extra > 0 and v_exam.duration_minutes > 0 then
    v_new_started_at := least(
      now(),
      greatest(
        v_attempt.started_at + make_interval(mins => v_extra),
        now() - make_interval(mins => greatest(0, v_exam.duration_minutes - v_extra))
      )
    );
  else
    v_new_started_at := v_attempt.started_at;
  end if;

  update public.exam_attempts
  set status = 'in_progress',
      submitted_at = null,
      violation_count = 0,
      started_at = v_new_started_at
  where id = p_attempt_id;

  select full_name into v_staff_name
  from public.staff_profiles
  where id = auth.uid()
  limit 1;

  insert into public.violations (attempt_id, exam_id, student_id, violation_type, details)
  values (
    v_attempt.id,
    v_attempt.exam_id,
    v_attempt.student_id,
    'PROCTOR_REOPEN',
    'Sesi dibuka kembali oleh ' || coalesce(v_staff_name, 'Staf') ||
      case when v_extra > 0 then ' (+' || v_extra || ' menit)' else '' end
  );

  return jsonb_build_object(
    'id', v_attempt.id,
    'status', 'in_progress',
    'started_at', v_new_started_at,
    'extra_minutes', v_extra
  );
end;
$$;

-- 3. Admin Duplicate Exam (clones exam settings + all questions in 1 transaction)
create or replace function public.admin_duplicate_exam(
  p_exam_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_src public.exams%rowtype;
  v_new public.exams%rowtype;
  v_qcount int := 0;
  v_new_token text;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak: khusus admin.';
  end if;

  select * into v_src from public.exams where id = p_exam_id;
  if not found then
    raise exception 'Paket ujian sumber tidak ditemukan.';
  end if;

  v_new_token := upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6));

  insert into public.exams (
    created_by,
    title,
    subject,
    target_class,
    description,
    duration_minutes,
    token,
    is_token_active,
    status,
    shuffle_questions,
    shuffle_options,
    max_violations,
    show_result,
    start_at,
    end_at
  )
  values (
    auth.uid(),
    v_src.title || ' (Salinan)',
    v_src.subject,
    v_src.target_class,
    v_src.description,
    v_src.duration_minutes,
    v_new_token,
    v_src.is_token_active,
    'draft',
    v_src.shuffle_questions,
    v_src.shuffle_options,
    v_src.max_violations,
    v_src.show_result,
    null,
    null
  )
  returning * into v_new;

  insert into public.questions (
    exam_id,
    question_type,
    question_text,
    question_image_url,
    option_a,
    option_b,
    option_c,
    option_d,
    option_e,
    option_a_image_url,
    option_b_image_url,
    option_c_image_url,
    option_d_image_url,
    option_e_image_url,
    correct_option,
    weight,
    order_index
  )
  select
    v_new.id,
    q.question_type,
    q.question_text,
    q.question_image_url,
    q.option_a,
    q.option_b,
    q.option_c,
    q.option_d,
    q.option_e,
    q.option_a_image_url,
    q.option_b_image_url,
    q.option_c_image_url,
    q.option_d_image_url,
    q.option_e_image_url,
    q.correct_option,
    q.weight,
    q.order_index
  from public.questions q
  where q.exam_id = p_exam_id
  order by q.order_index asc, q.created_at asc;

  get diagnostics v_qcount = row_count;

  return to_jsonb(v_new) || jsonb_build_object('question_count', v_qcount);
end;
$$;

-- 4. Least-Privilege Grants
revoke all on function public.staff_reopen_attempt(uuid, int) from public, anon;
grant execute on function public.staff_reopen_attempt(uuid, int) to authenticated;

revoke all on function public.admin_duplicate_exam(uuid) from public, anon;
grant execute on function public.admin_duplicate_exam(uuid) to authenticated;
