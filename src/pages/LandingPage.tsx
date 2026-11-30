import { Link } from "react-router-dom";
import {
  ArrowRight,
  GraduationCap,
  Info,
  Lock,
  Palette,
  ShieldCheck,
  Sparkles,
  UserCog,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { AlertBanner, Badge, Button, ThemeToggle } from "../components/ui";
import { resetDemoData } from "../services/cbtService";

export function LandingPage() {
  const { settings, settingsLoading, isDemoMode, showToast, refreshSettings } = useApp();

  const handleResetDemo = async () => {
    resetDemoData();
    await refreshSettings();
    showToast("Data Mode Demo berhasil dikembalikan ke kondisi awal.", "success");
  };

  return (
    <div className="min-h-screen mac-ambient-bg text-text flex flex-col">
      {/* Floating macOS Liquid Glass Bar */}
      <div className="sticky top-3 z-30 px-4 sm:px-8">
        <header className="mac-liquid-glass max-w-[1040px] w-full mx-auto rounded-pill px-4 sm:px-5 h-[56px] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {settings?.school_logo_url ? (
              <img
                src={settings.school_logo_url}
                alt={`Logo ${settings.school_name}`}
                className="w-8 h-8 rounded-pill object-cover border border-border shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-pill bg-accent text-on-accent flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-text truncate">
                {settingsLoading ? "Memuat..." : settings?.school_name ?? "Moes CBT"}
              </p>
              <p className="text-[11px] text-text-muted truncate">
                Tahun Ajaran {settings?.academic_year ?? "2026/2027"}
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-medium text-text-muted hover:text-text hover:bg-surface-subtle/80 transition"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tentang</span>
            </Link>
            <Link
              to="/design"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-medium text-text-muted hover:text-text hover:bg-surface-subtle/80 transition"
            >
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Design System</span>
            </Link>
            <ThemeToggle />
          </nav>
        </header>
      </div>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-8 py-8 sm:py-14 space-y-8">
        {isDemoMode && (
          <AlertBanner variant="info" title="Mode Demo Lokal Aktif">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Semua data berjalan lokal di browser Anda (Siswa: <strong>2026001 / 123456</strong>, Admin: <strong>admin@moescbt.local / admin123</strong>).
              </span>
              <Button size="sm" variant="secondary" onClick={handleResetDemo}>
                Reset Data Demo
              </Button>
            </div>
          </AlertBanner>
        )}

        {/* Hero Window */}
        <section className="mac-liquid-glass rounded-xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent" dot>Moes CBT v1.0</Badge>
            <Badge variant="success">Anti-Lemot & Skala Besar</Badge>
            <Badge variant="neutral">Terkunci 1 Perangkat</Badge>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-text">
              {settings?.school_tagline ?? "Portal Ujian Berbasis Komputer Modern"}
            </h1>
            <p className="text-sm sm:text-base text-text-muted leading-relaxed">
              Platform ujian sekolah cepat, tenang, dan aman dengan dukungan rumus matematika KaTeX, reaksi kimia, aksara Arab RTL, Aksara Jawa, serta proteksi anti-nyontek.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <Link
              to="/login"
              className="group mac-liquid-pill p-5 rounded-lg flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-md bg-accent text-on-accent flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-bold text-text">Portal Siswa</h2>
                <p className="text-xs text-text-muted leading-relaxed">
                  Masuk dengan NIS dan PIN peserta untuk melihat jadwal ujian aktif dan mulai mengerjakan soal.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                Masuk sebagai Siswa
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>

            <Link
              to="/admin-login"
              className="group mac-liquid-pill p-5 rounded-lg flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-md bg-surface border border-border text-text flex items-center justify-center">
                  <UserCog className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-bold text-text">Portal Admin & Pengawas</h2>
                <p className="text-xs text-text-muted leading-relaxed">
                  Kelola bank soal Word/Excel, kartu peserta, berita acara, koreksi esai, serta pantau pelanggaran.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text">
                Masuk sebagai Staf
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          </div>
        </section>

        {/* Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="mac-window p-5 space-y-2">
            <ShieldCheck className="w-5 h-5 text-success" aria-hidden="true" />
            <h3 className="text-sm font-bold text-text">Validasi Sisi Server</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Sesi perangkat, timer ujian, dan penilaian otomatis dikunci aman di server tanpa membocorkan kunci jawaban.
            </p>
          </div>
          <div className="mac-window p-5 space-y-2">
            <Lock className="w-5 h-5 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-bold text-text">Auto-Save 3 Lapis</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Jawaban tersimpan lokal seketika, sinkron saat berpindah nomor, berkala, dan sebelum halaman ditutup.
            </p>
          </div>
          <div className="mac-window p-5 space-y-2">
            <Sparkles className="w-5 h-5 text-warning" aria-hidden="true" />
            <h3 className="text-sm font-bold text-text">Import Word & KaTeX</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Impor soal dari file Word (.docx) beserta gambar otomatis, Excel, dan rumus ilmiah offline.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
