import { Link } from "react-router-dom";
import {
  ArrowRight,
  Copy,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  Info,
  Lock,
  Palette,
  RotateCcw,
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

  const handleCopy = async (label: string, value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      showToast(`${label} (${value}) disalin.`, "success");
    } catch {
      showToast(`${label}: ${value}`, "info");
    }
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
            {isDemoMode && (
              <a
                href="https://moestech.my.id/#work/moes-cbt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-pill text-xs font-medium text-text-muted hover:text-text hover:bg-surface-subtle/80 transition"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">MoesTech</span>
              </a>
            )}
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

        {/* Demo Showcase Credentials Cards (Demo Mode Only) */}
        {isDemoMode && (
          <section aria-label="Akun Demo Publik" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="mac-liquid-glass rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-text">Akun Demo Siswa</h2>
                    <p className="text-xs text-text-muted">
                      Coba halaman daftar ujian, token, dan ruang ujian
                    </p>
                  </div>
                </div>
                <Badge variant="accent">Siap Pakai</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-md bg-surface-subtle/80 border border-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] text-text-muted block">NIS Peserta</span>
                    <span className="font-mono font-bold text-text mac-tabular">2026001</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Salin NIS demo siswa"
                    onClick={() => void handleCopy("NIS Demo Siswa", "2026001")}
                    className="p-1.5 rounded-sm text-text-muted hover:text-accent hover:bg-surface cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="p-3 rounded-md bg-surface-subtle/80 border border-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] text-text-muted block">PIN Akses</span>
                    <span className="font-mono font-bold text-text mac-tabular">123456</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Salin PIN demo siswa"
                    onClick={() => void handleCopy("PIN Demo Siswa", "123456")}
                    className="p-1.5 rounded-sm text-text-muted hover:text-accent hover:bg-surface cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-text-muted mac-tabular">Tersedia NIS 2026001 – 2026005</span>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  Buka Login Siswa
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="mac-liquid-glass rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-success-soft text-success flex items-center justify-center shrink-0">
                    <UserCog className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-text">Akun Demo Admin & Pengawas</h2>
                    <p className="text-xs text-text-muted">
                      Kelola bank soal, kartu A4, berita acara & nilai
                    </p>
                  </div>
                </div>
                <Badge variant="success">RBAC</Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-md bg-surface-subtle/80 border border-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] text-text-muted block">Admin (Full)</span>
                    <span className="font-mono font-bold text-text truncate block">admin@moescbt.local</span>
                    <span className="font-mono text-[11px] text-text-muted">Sandi: admin123</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Salin email admin demo"
                    onClick={() => void handleCopy("Email Admin Demo", "admin@moescbt.local")}
                    className="p-1.5 rounded-sm text-text-muted hover:text-accent hover:bg-surface cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="p-3 rounded-md bg-surface-subtle/80 border border-border flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] text-text-muted block">Operator (Pengawas)</span>
                    <span className="font-mono font-bold text-text truncate block">operator@moescbt.local</span>
                    <span className="font-mono text-[11px] text-text-muted">Sandi: operator123</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Salin email operator demo"
                    onClick={() => void handleCopy("Email Operator Demo", "operator@moescbt.local")}
                    className="p-1.5 rounded-sm text-text-muted hover:text-accent hover:bg-surface cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-text-muted">Token ujian aktif: MOES26</span>
                <Link
                  to="/admin-login"
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  Buka Login Staf
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )}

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

        {/* Public Distribution CTA (Demo Mode Only) */}
        {isDemoMode && (
          <section className="mac-liquid-glass rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-xl">
              <Badge variant="success" dot>100% Gratis & Open Source • MoesTech®</Badge>
              <h2 className="text-lg sm:text-xl font-bold text-text">
                Berminat Memasang Moes CBT di Sekolah Anda?
              </h2>
              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                Unduh arsip kode sumber lengkap (React 19 + Supabase), baca panduan instalasi di GitHub, atau kembali ke halaman produk MoesTech®.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="https://github.com/moesstudio/moes-cbt/archive/refs/heads/main.zip"
                download="moes-cbt-main.zip"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md text-sm font-semibold bg-accent text-on-accent hover:bg-accent-hover shadow-card transition"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download Aplikasi (.zip)</span>
              </a>
              <a
                href="https://github.com/moesstudio/moes-cbt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md text-sm font-semibold bg-surface text-text border border-border hover:bg-surface-subtle shadow-card transition"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Panduan & GitHub</span>
              </a>
              <a
                href="https://moestech.my.id/#work/moes-cbt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md text-sm font-semibold bg-surface text-text border border-border hover:bg-surface-subtle shadow-card transition"
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
                <span>Halaman MoesTech®</span>
              </a>
              <Button
                variant="ghost"
                size="md"
                onClick={() => void handleResetDemo()}
                icon={<RotateCcw className="w-4 h-4" />}
              >
                Reset Demo
              </Button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
