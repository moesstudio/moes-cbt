import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  Clock,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { cbtService } from "../services/cbtService";
import type { StudentExamListItem } from "../types/cbt";
import { AlertBanner, Badge, Button, Modal, TextInput, ThemeToggle } from "../components/ui";

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const { settings, studentSession, setStudentSession, showToast } = useApp();

  const [exams, setExams] = useState<StudentExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const [tokenModalExam, setTokenModalExam] = useState<StudentExamListItem | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenError, setTokenError] = useState("");

  useEffect(() => {
    if (!studentSession) {
      navigate("/login", { replace: true });
    }
  }, [studentSession, navigate]);

  const loadExams = useCallback(async () => {
    if (!studentSession) return;
    setLoading(true);
    setError("");
    try {
      const list = await cbtService.getStudentExams(
        studentSession.id,
        studentSession.session_token
      );
      setExams(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat daftar ujian.";
      if (msg.includes("SESSION_INVALID")) {
        setStudentSession(null);
        showToast("Sesi perangkat Anda telah direset. Silakan login ulang.", "warning");
        navigate("/login", { replace: true });
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [studentSession, setStudentSession, showToast, navigate]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const handleLogout = async () => {
    if (!studentSession) return;
    setLoggingOut(true);
    try {
      await cbtService.logoutStudentSession(
        studentSession.id,
        studentSession.session_token
      );
    } finally {
      setStudentSession(null);
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  };

  const handleStartExam = (exam: StudentExamListItem) => {
    if (exam.attempt?.status === "in_progress" || !exam.is_token_active) {
      navigate(`/student/exam/${exam.id}`);
      return;
    }
    setTokenInput("");
    setTokenError("");
    setTokenModalExam(exam);
  };

  const handleConfirmToken = () => {
    if (!tokenModalExam) return;
    if (!tokenInput.trim()) {
      setTokenError("Token ujian wajib diisi.");
      return;
    }
    const targetId = tokenModalExam.id;
    const cleanToken = tokenInput.trim().toUpperCase();
    setTokenModalExam(null);
    navigate(`/student/exam/${targetId}`, { state: { token: cleanToken } });
  };

  if (!studentSession) return null;

  return (
    <div className="min-h-screen bg-bg text-text flex flex-col">
      <header className="mac-toolbar sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={settings?.school_logo_url || "/moes-cbt-icon.png"}
            alt={`Logo ${settings?.school_name ?? "Moes CBT"}`}
            className="w-8 h-8 rounded-sm object-cover border border-border shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-text truncate">
              {settings?.school_name ?? "Moes CBT"}
            </p>
            <p className="text-[11px] text-text-muted truncate">
              Dashboard Peserta Ujian
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadExams()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            aria-label="Muat ulang daftar ujian"
          >
            <span className="hidden sm:inline">Muat Ulang</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={loggingOut}
            onClick={handleLogout}
            icon={<LogOut className="w-3.5 h-3.5" />}
          >
            Keluar
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Student Identity Card */}
        <section className="mac-window p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" dot>Perangkat Terkunci Aman</Badge>
              {studentSession.exam_room && (
                <Badge variant="neutral">{studentSession.exam_room}</Badge>
              )}
            </div>
            <h1 className="text-xl font-bold text-text truncate">
              {studentSession.full_name}
            </h1>
            <p className="text-xs text-text-muted mac-tabular">
              NIS: <strong className="text-text">{studentSession.nis}</strong> • Kelas:{" "}
              <strong className="text-text">{studentSession.class_name}</strong>
            </p>
          </div>
          <p className="text-xs text-text-muted max-w-xs">
            Gunakan tombol <strong>Keluar</strong> jika Anda ingin berpindah ke perangkat lain setelah selesai.
          </p>
        </section>

        {error && (
          <AlertBanner variant="danger" title="Gagal Memuat Ujian">
            {error}
          </AlertBanner>
        )}

        {/* Exam List */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-text">Daftar Ujian Aktif</h2>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="mac-window p-5 space-y-3 animate-pulse">
                  <div className="h-4 bg-surface-subtle rounded-sm w-1/3" />
                  <div className="h-6 bg-surface-subtle rounded-sm w-3/4" />
                  <div className="h-10 bg-surface-subtle rounded-md w-full" />
                </div>
              ))}
            </div>
          ) : exams.length === 0 ? (
            <div className="mac-window p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-text-muted mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-text">Belum ada ujian aktif</p>
              <p className="text-xs text-text-muted">
                Ujian untuk kelas {studentSession.class_name} akan muncul di sini saat diaktifkan oleh pengawas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {exams.map((exam) => {
                const status = exam.attempt?.status;
                const isDone = status === "submitted" || status === "disqualified";

                return (
                  <article key={exam.id} className="mac-window p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="neutral">{exam.subject}</Badge>
                        {status === "submitted" ? (
                          <Badge variant="success" dot>Selesai</Badge>
                        ) : status === "disqualified" ? (
                          <Badge variant="danger" dot>Diskualifikasi</Badge>
                        ) : status === "in_progress" ? (
                          <Badge variant="warning" dot>Sedang Berlangsung</Badge>
                        ) : (
                          <Badge variant="accent">Tersedia</Badge>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-text leading-snug">
                        {exam.title}
                      </h3>
                      {exam.description && (
                        <p className="text-xs text-text-muted leading-relaxed">
                          {exam.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted pt-1 mac-tabular">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {exam.duration_minutes > 0 ? `${exam.duration_minutes} menit` : "Tanpa batas waktu"}
                        </span>
                        <span>• {exam.question_count} soal</span>
                        {exam.is_token_active && (
                          <span className="inline-flex items-center gap-1 text-accent font-medium">
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            Perlu Token
                          </span>
                        )}
                      </div>
                    </div>

                    {isDone ? (
                      <div className="p-3 rounded-md bg-surface-subtle/70 border border-border flex items-center justify-between text-xs">
                        <span className="text-text-muted font-medium">
                          {status === "disqualified" ? "Terkunci Pelanggaran" : "Nilai Akhir"}
                        </span>
                        <span className="font-bold text-text mac-tabular text-sm">
                          {exam.show_result && exam.attempt?.score !== null
                            ? `${exam.attempt?.score}`
                            : "Disembunyikan Admin"}
                        </span>
                      </div>
                    ) : (
                      <Button
                        className="w-full"
                        onClick={() => handleStartExam(exam)}
                        icon={<Play className="w-4 h-4" />}
                      >
                        {status === "in_progress" ? "Lanjutkan Ujian" : "Mulai Ujian"}
                      </Button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Token Verification Modal */}
      <Modal
        open={Boolean(tokenModalExam)}
        onClose={() => setTokenModalExam(null)}
        title="Masukkan Token Ujian"
        subtitle={tokenModalExam?.title}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTokenModalExam(null)}>
              Batal
            </Button>
            <Button onClick={handleConfirmToken}>Verifikasi & Mulai</Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextInput
            label="Token dari Pengawas / Admin"
            placeholder="Contoh: MOES26"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
            error={tokenError}
            autoFocus
          />
          <p className="text-xs text-text-muted">
            Pastikan koneksi stabil sebelum menekan tombol Verifikasi & Mulai.
          </p>
        </div>
      </Modal>
    </div>
  );
}
