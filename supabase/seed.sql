-- ============================================================================
-- MOES CBT - REALISTIC FAKE SEED DATA (DEVELOPMENT & INITIAL SETUP)
-- Catatan: Tidak menggunakan data pribadi nyata.
-- ============================================================================

-- 1. Seed 10 Siswa Contoh (NIS 2026001 - 2026010, PIN: 123456)
do $$
declare
  v_key text;
  v_row record;
begin
  select value into v_key from public.app_secrets where key = 'student_pin_key';

  for v_row in
    select * from (values
      ('2026001', 'Ahmad Fauzan', 'XII IPA 1', 'Ruang 01'),
      ('2026002', 'Aisyah Putri Rahma', 'XII IPA 1', 'Ruang 01'),
      ('2026003', 'Aldi Pratama', 'XII IPA 1', 'Ruang 01'),
      ('2026004', 'Alifia Nurulita', 'XII IPA 1', 'Ruang 01'),
      ('2026005', 'Andika Saputra', 'XII IPA 2', 'Ruang 01'),
      ('2026006', 'Anisa Fitria', 'XII IPA 2', 'Ruang 02'),
      ('2026007', 'Arif Hidayat', 'XII IPA 2', 'Ruang 02'),
      ('2026008', 'Aulia Zahra', 'XII IPA 2', 'Ruang 02'),
      ('2026009', 'Bagas Kurniawan', 'XII IPS 1', 'Ruang 02'),
      ('2026010', 'Bunga Lestari', 'XII IPS 1', 'Ruang 02')
    ) as t(nis, full_name, class_name, exam_room)
  loop
    insert into public.students (nis, full_name, class_name, exam_room, access_code_hash, access_code_enc, is_active)
    values (
      v_row.nis,
      v_row.full_name,
      v_row.class_name,
      v_row.exam_room,
      extensions.crypt('123456', extensions.gen_salt('bf')),
      extensions.pgp_sym_encrypt('123456', v_key),
      true
    )
    on conflict (nis) do nothing;
  end loop;
end $$;

-- 2. Seed 2 Ujian Aktif & 6 Butir Soal Contoh (5 Tipe + KaTeX/Kimia/Arab/Jawa)
insert into public.exams (
  id, title, subject, target_class, description, duration_minutes, token,
  is_token_active, status, shuffle_questions, shuffle_options, max_violations, show_result
)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Penilaian Akhir Semester — Matematika & Sains Terpadu',
    'Matematika & IPA',
    'Semua',
    'Ujian contoh mencakup 5 tipe soal, rumus KaTeX, reaksi kimia, teks Arab RTL, dan Aksara Jawa.',
    60,
    'MOES26',
    true,
    'active',
    true,
    true,
    3,
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Simulasi Literasi (Tanpa Token)',
    'Bahasa Indonesia',
    'XII IPA 1, XII IPA 2',
    'Ujian latihan cepat untuk uji coba koneksi siswa.',
    45,
    'SIMULASI',
    false,
    'active',
    false,
    false,
    3,
    true
  )
on conflict (id) do nothing;

insert into public.questions (
  id, exam_id, question_type, question_text,
  option_a, option_b, option_c, option_d, option_e,
  correct_option, weight, order_index
)
values
  (
    '33333333-3333-4333-8333-333333333301',
    '11111111-1111-4111-8111-111111111101',
    'single_choice',
    'Jika diketahui fungsi $f(x) = 2x^2 - 3x + 5$, maka nilai dari $f(3)$ adalah ...',
    '12', '14', '16', '18', '20',
    'B', 15, 1
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    '11111111-1111-4111-8111-111111111101',
    'multiple_choice',
    'Pilih SEMUA pernyataan yang benar mengenai bilangan prima dan reaksi $\ce{2H2 + O2 -> 2H2O}$:',
    '2 adalah satu-satunya bilangan prima genap',
    '1 termasuk bilangan prima',
    '17 hanya habis dibagi 1 dan dirinya sendiri',
    'Reaksi menghasilkan molekul air $\ce{H2O}$',
    'Semua bilangan ganjil adalah prima',
    'A,C,D', 20, 2
  ),
  (
    '33333333-3333-4333-8333-333333333303',
    '11111111-1111-4111-8111-111111111101',
    'short_answer',
    'Protokol standar transfer halaman web terenkripsi pada port 443 adalah ... (singkatan huruf kapital)',
    '', '', '', '', '',
    'HTTPS', 15, 3
  ),
  (
    '33333333-3333-4333-8333-333333333304',
    '11111111-1111-4111-8111-111111111101',
    'single_choice',
    E'Perhatikan kalimat Arab berikut:\nبِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\nLafal pertama pada kalimat tersebut adalah ...',
    'بِسْمِ', 'اللَّهِ', 'الرَّحْمَٰنِ', 'الرَّحِيمِ', 'الحَمْدُ',
    'A', 15, 4
  ),
  (
    '33333333-3333-4333-8333-333333333305',
    '11111111-1111-4111-8111-111111111101',
    'single_choice',
    E'Aksara Jawa ing ngisor iki unine yaiku:\nꦲꦤꦕꦫꦏ',
    'datasawala', 'hanacaraka', 'padhajayanya', 'magabathanga', 'aksara murda',
    'B', 15, 5
  ),
  (
    '33333333-3333-4333-8333-333333333306',
    '11111111-1111-4111-8111-111111111101',
    'essay',
    'Jelaskan perbedaan utama antara enkripsi simetris dan asimetris dalam keamanan web!',
    '', '', '', '', '',
    '', 20, 6
  )
on conflict (id) do nothing;

-- ============================================================================
-- 3. PANDUAN AKTIVASI ADMIN PERTAMA (JALANKAN MANUAL SETELAH BUAT USER AUTH)
-- ============================================================================
-- 1) Buat akun staf di Supabase Dashboard -> Authentication -> Users -> Add user.
-- 2) Salin User UID-nya, lalu jalankan perintah SQL berikut dengan UID tersebut:
--
-- insert into public.staff_profiles (id, username, full_name, role, is_active)
-- values (
--   'PASTE-AUTH-USER-UUID-DISINI',
--   'admin',
--   'Administrator Utama',
--   'admin',
--   true
-- )
-- on conflict (id) do update set role = 'admin', is_active = true;
