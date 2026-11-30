import { Link } from "react-router-dom";
import { ArrowLeft, Cpu, GraduationCap, Lock, ShieldCheck } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Badge, ThemeToggle } from "../components/ui";

export function AboutPage() {
  const { settings } = useApp();

  return (
    <div className="min-h-screen bg-bg text-text p-4 sm:p-8 flex flex-col justify-center">
      <div className="max-w-3xl w-full mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text transition"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
          <ThemeToggle />
        </div>

        <div className="mac-window p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-md bg-accent text-on-accent flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <Badge variant="accent">Tentang Moes CBT</Badge>
              <h1 className="text-xl sm:text-2xl font-bold text-text mt-1">
                {settings?.school_name ?? "Moes CBT"} — Versi 1.0
              </h1>
            </div>
          </div>

          <p className="text-sm text-text-muted leading-relaxed">
            Moes CBT adalah sistem ujian berbasis komputer modern dengan antarmuka tenang bergaya desktop, dibangun bersih untuk pelaksanaan evaluasi sekolah skala kecil hingga besar (1.000+ peserta).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-md bg-surface-subtle/60 border border-border space-y-1.5">
              <Cpu className="w-5 h-5 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-bold text-text">Arsitektur Anti-Lemot</h2>
              <p className="text-xs text-text-muted">
                Code splitting, server-side pagination, agregasi SQL, dan penyimpanan media terpisah.
              </p>
            </div>
            <div className="p-4 rounded-md bg-surface-subtle/60 border border-border space-y-1.5">
              <ShieldCheck className="w-5 h-5 text-success" aria-hidden="true" />
              <h2 className="text-sm font-bold text-text">Keamanan Tervalidasi</h2>
              <p className="text-xs text-text-muted">
                Token sesi tervalidasi di setiap RPC, batas waktu server-side, dan RBAC Admin/Pengawas.
              </p>
            </div>
            <div className="p-4 rounded-md bg-surface-subtle/60 border border-border space-y-1.5">
              <Lock className="w-5 h-5 text-warning" aria-hidden="true" />
              <h2 className="text-sm font-bold text-text">5 Tipe Soal & Rich Text</h2>
              <p className="text-xs text-text-muted">
                PG, PG Kompleks, Isian, Uraian, KaTeX, kimia mhchem, Arab RTL, dan Aksara Jawa.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
            <span>© 2026 Ujang Mustamar • Moes CBT v1.0</span>
            <span>Lisensi MIT</span>
          </div>
        </div>
      </div>
    </div>
  );
}
