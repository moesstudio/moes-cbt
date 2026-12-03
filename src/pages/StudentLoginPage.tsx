import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, IdCard, ShieldAlert } from "lucide-react";
import { useApp } from "../context/AppContext";
import { cbtService } from "../services/cbtService";
import { checkExamBrowser } from "../utils/browserGuard";
import { AlertBanner, Badge, Button, PasswordInput, TextInput, ThemeToggle } from "../components/ui";

export function StudentLoginPage() {
  const navigate = useNavigate();
  const { settings, studentSession, setStudentSession, getDeviceToken, showToast, isDemoMode } =
    useApp();

  const [nis, setNis] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (studentSession) {
      navigate("/student", { replace: true });
    }
  }, [studentSession, navigate]);

  const browserCheck = checkExamBrowser(settings);
  const isExamBrowserApp =
    typeof navigator !== "undefined" &&
    navigator.userAgent.includes("MoesCBT-ExamBrowser");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!nis.trim() || !pin.trim()) {
      setError("NIS dan PIN wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const session = await cbtService.verifyStudentLogin(nis, pin, getDeviceToken());
      setStudentSession(session);
      showToast(`Selamat datang, ${session.full_name}`, "success");
      navigate("/student", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk ke portal siswa.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mac-ambient-bg text-text flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto space-y-4">
        <div className="flex items-center justify-between">
          {isExamBrowserApp ? (
            <span />
          ) : (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text transition"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Beranda Sekolah
            </Link>
          )}
          <div className="flex items-center gap-2">
            <Badge variant="neutral">Portal Siswa</Badge>
            <ThemeToggle />
          </div>
        </div>

        <div className="mac-liquid-glass rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <img
              src={settings?.school_logo_url || "/moes-cbt-icon.png"}
              alt={`Logo ${settings?.school_name ?? "Moes CBT"}`}
              className="w-11 h-11 rounded-md object-cover border border-border shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-text truncate">
                Login Peserta Ujian
              </h1>
              <p className="text-xs text-text-muted truncate">
                {settings?.school_name ?? "Moes CBT"}
              </p>
            </div>
          </div>

          {!browserCheck.allowed && (
            <AlertBanner variant="danger" title="Browser Tidak Diizinkan">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Ujian mewajibkan aplikasi Safe Exam Browser / Exam Browser yang terdaftar di sekolah.
                </span>
              </div>
            </AlertBanner>
          )}

          {error && (
            <AlertBanner variant="danger" title="Gagal Masuk">
              {error}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <TextInput
              label="Nomor Induk Siswa (NIS)"
              placeholder="Contoh: 2026001"
              value={nis}
              onChange={(e) => setNis(e.target.value)}
              leftIcon={<IdCard className="w-4 h-4" />}
              autoComplete="username"
              disabled={!browserCheck.allowed || loading}
            />

            <PasswordInput
              label="PIN / Kata Sandi"
              placeholder="Masukkan PIN peserta"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoComplete="current-password"
              disabled={!browserCheck.allowed || loading}
            />

            <Button
              type="submit"
              className="w-full"
              size="lg"
              loading={loading}
              disabled={!browserCheck.allowed}
            >
              Masuk ke Ruang Siswa
            </Button>
          </form>

          {isDemoMode && (
            <div className="p-3 rounded-md bg-surface-subtle/70 border border-border text-xs space-y-2">
              <p className="font-semibold text-text">Akun Demo Cepat:</p>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setNis("2026001");
                    setPin("123456");
                  }}
                >
                  Siswa Aktif (2026001)
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setNis("2026003");
                    setPin("123456");
                  }}
                >
                  Simulasi Terkunci (2026003)
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
