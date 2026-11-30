# Moes CBT

Sistem Ujian Berbasis Komputer (CBT) modern bergaya antarmuka desktop yang tenang, responsif, aman, dan dirancang untuk skala kecil hingga 1.000+ peserta serentak menggunakan **React + Vite + Tailwind CSS v4** dan **Supabase**.

## Fitur Utama

* **Portal Siswa Terkunci 1 Perangkat**: Login NIS + PIN (`bcrypt`), penguncian perangkat aktif, auto-save 3 lapis (`localStorage`, pindah soal, berkala 30 detik, dan `pagehide`/`beforeunload`), acak soal/opsi deterministik, serta proteksi anti-nyontek (mode fullscreen wajib, deteksi pindah tab/blur, blokir copy-paste & shortcut, dan pembatasan Exam Browser).
* **5 Tipe Soal & Rich Content Offline**: Pilihan Ganda, PG Kompleks, Isian Singkat, Uraian, dan Uraian Kertas; mendukung rumus Matematika & Kimia (`KaTeX` + `mhchem` lokal), teks Arab RTL (`dir="auto"`), Aksara Jawa, serta sanitasi HTML ketat (`DOMPurify`).
* **Portal Admin & Pengawas (RBAC)**: Ringkasan ter-throttle, Daftar Siswa (import/export Excel + reset perangkat), Ruang Ujian, Kartu Peserta & Berita Acara siap cetak A4, Bank Soal (import Word `.docx` beserta gambar otomatis ke WebP Object Storage), Koreksi Manual Esai, Analisis Butir Soal di SQL, dan Log Pelanggaran Realtime.
* **Mode Demo Otomatis**: Apabila konfigurasi Supabase (`public/config.json` atau `.env.local`) masih kosong, aplikasi otomatis berjalan dalam Mode Demo lokal menggunakan `localStorage`.

## Quick Start

### 1. Menjalankan Secara Lokal (Mode Demo)

```bash
npm install
npm run dev
```

Akun uji coba Mode Demo:
* **Siswa**: NIS `2026001` / PIN `123456` (Token ujian: `MOES26`)
* **Admin Utama**: `admin@moescbt.local` / `admin123`
* **Operator / Pengawas**: `pengawas@moescbt.local` / `pengawas123`

### 2. Menghubungkan ke Supabase (Produksi)

1. Buat project baru di Supabase (region **Southeast Asia / Singapore**).
2. Jalankan migrasi SQL pada `supabase/migrations/202611300001_initial_schema.sql` di **SQL Editor** Supabase.
3. *(Opsional)* Jalankan `supabase/seed.sql` untuk data awal, lalu daftarkan User UID Admin pertama Anda ke tabel `public.staff_profiles`.
4. Salin `.env.example` menjadi `.env.local` (atau isi `public/config.json`) dengan `Project URL` dan `Publishable / Anon Key` Supabase Anda. Jangan pernah menaruh `service_role` key di frontend.

## Perintah Tersedia

* `npm run dev` — Menjalankan server pengembangan Vite.
* `npm run build` — Memeriksa TypeScript (`tsc -b`) dan membangun bundel produksi di `dist/`.
* `npm run preview` — Pratinjau hasil build produksi secara lokal.
* `npm run test:e2e` — Menjalankan rangkaian pengujian end-to-end Playwright + audit aksesibilitas Axe WCAG AA.

## License & Copyright

Copyright (c) 2026 **Ujang Mustamar**

Dirilis di bawah lisensi **MIT** — lihat berkas [LICENSE](LICENSE) untuk rincian lengkap.
