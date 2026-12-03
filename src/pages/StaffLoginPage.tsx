import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail } from "lucide-react";
import { useApp } from "../context/AppContext";
import { cbtService } from "../services/cbtService";
import { AlertBanner, Badge, Button, PasswordInput, TextInput, ThemeToggle } from "../components/ui";

export function StaffLoginPage() {
  const navigate = useNavigate();
  const { settings, staffSession, setStaffSession, showToast, isDemoMode } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (staffSession) {
      navigate("/admin", { replace: true });
    }
  }, [staffSession, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Email/username dan kata sandi wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const session = await cbtService.loginStaff(email, password);
      setStaffSession(session);
      showToast(`Masuk sebagai ${session.user.full_name}`, "success");
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal login staf.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mac-ambient-bg text-text flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text transition"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Beranda Sekolah
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="neutral">Portal Staf & Pengawas</Badge>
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
                Login Admin & Operator
              </h1>
              <p className="text-xs text-text-muted truncate">
                {settings?.school_name ?? "Moes CBT"}
              </p>
            </div>
          </div>

          {error && (
            <AlertBanner variant="danger" title="Login Ditolak">
              {error}
            </AlertBanner>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <TextInput
              label="Email atau Username Staf"
              placeholder="admin@moescbt.local"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              autoComplete="username"
              disabled={loading}
            />

            <PasswordInput
              label="Kata Sandi"
              placeholder="Masukkan kata sandi staf"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={loading}
            />

            <Button type="submit" className="w-full" size="lg" loading={loading}>
              Masuk ke Panel Kontrol
            </Button>
          </form>

          {isDemoMode && (
            <div className="p-3 rounded-md bg-surface-subtle/70 border border-border text-xs space-y-2">
              <p className="font-semibold text-text">Akun Demo Staf (RBAC):</p>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEmail("admin@moescbt.local");
                    setPassword("admin123");
                  }}
                >
                  Admin Utama
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEmail("pengawas@moescbt.local");
                    setPassword("pengawas123");
                  }}
                >
                  Operator / Pengawas
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
