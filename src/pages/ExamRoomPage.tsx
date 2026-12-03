import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  LayoutGrid,
  RefreshCw,
  Send,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { cbtService } from "../services/cbtService";
import type { StartExamPayload, StudentQuestion, SubmitExamResult } from "../types/cbt";
import { checkExamBrowser } from "../utils/browserGuard";
import { deterministicShuffle } from "../utils/shuffle";
import {
  Badge,
  Button,
  ConfirmDialog,
  CountdownTimer,
  FullscreenGateOverlay,
  Modal,
  QuestionNavigatorGrid,
  RichContentRenderer,
  ThemeToggle,
} from "../components/ui";

interface RenderedQuestion extends StudentQuestion {
  optionOrder: ("A" | "B" | "C" | "D" | "E")[];
}

export function ExamRoomPage() {
  const { examId } = useParams<{ examId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, studentSession, setStudentSession, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [payload, setPayload] = useState<StartExamPayload | null>(null);
  const [questions, setQuestions] = useState<RenderedQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<"saved" | "saving" | "offline">(
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "saved"
  );
  const [inspectorOpenMobile, setInspectorOpenMobile] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== "undefined" ? Boolean(document.fullscreenElement) : true
  );
  const [violationModal, setViolationModal] = useState<{
    type: string;
    details: string;
    count: number;
    max: number;
  } | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitExamResult | null>(null);

  const attemptIdRef = useRef<string | null>(null);
  const answersRef = useRef<Record<string, string>>({});
  const dirtyRef = useRef(false);
  const submittedRef = useRef(false);
  const lastViolationTsRef = useRef(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    if (!studentSession) {
      navigate("/login", { replace: true });
    }
  }, [studentSession, navigate]);

  const browserCheck = useMemo(() => checkExamBrowser(settings), [settings]);

  // Load exam session & questions
  useEffect(() => {
    if (!studentSession || !examId || !browserCheck.allowed) return;
    let active = true;

    (async () => {
      setLoading(true);
      setError("");
      try {
        const navToken = (location.state as { token?: string } | null)?.token ?? null;
        const data = await cbtService.startOrResumeExam(
          studentSession.id,
          studentSession.session_token,
          examId,
          navToken
        );
        if (!active) return;

        attemptIdRef.current = data.attempt.id;
        setPayload(data);

        // Merge server answers with any local offline buffer
        let mergedAnswers = { ...(data.attempt.answers || {}) };
        try {
          const cached = localStorage.getItem(`moes_cbt_answers_${data.attempt.id}`);
          if (cached) {
            const parsed = JSON.parse(cached) as Record<string, string>;
            if (parsed && typeof parsed === "object") {
              mergedAnswers = { ...mergedAnswers, ...parsed };
              dirtyRef.current = true;
            }
          }
        } catch {
          // ignore cache read error
        }

        answersRef.current = mergedAnswers;
        setAnswers(mergedAnswers);

        const seed = data.attempt.shuffle_seed || 1;
        const orderedQuestions = data.exam.shuffle_questions
          ? deterministicShuffle(data.questions, seed)
          : data.questions;

        const withOptions: RenderedQuestion[] = orderedQuestions.map((q, idx) => {
          const available = (["A", "B", "C", "D", "E"] as const).filter(
            (letter) =>
              Boolean(q[`option_${letter.toLowerCase()}` as keyof StudentQuestion]) ||
              Boolean(q[`option_${letter.toLowerCase()}_image_url` as keyof StudentQuestion])
          );
          const optionOrder =
            data.exam.shuffle_options && available.length > 1
              ? deterministicShuffle(available, seed + idx + 17)
              : available;
          return { ...q, optionOrder };
        });

        setQuestions(withOptions);

        if (data.exam.duration_minutes > 0) {
          const nowMs = new Date(data.server_now).getTime();
          const endMs =
            new Date(data.attempt.started_at).getTime() +
            data.exam.duration_minutes * 60 * 1000;
          setSecondsLeft(Math.max(0, Math.floor((endMs - nowMs) / 1000)));
        } else {
          setSecondsLeft(null);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memuat ruang ujian.";
        if (msg.includes("SESSION_INVALID")) {
          setStudentSession(null);
          showToast("Sesi perangkat Anda tidak valid.", "warning");
          navigate("/login", { replace: true });
          return;
        }
        if (active) setError(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [examId, studentSession, browserCheck.allowed, location.state, navigate, setStudentSession, showToast]);

  // Sync answers helper
  const syncAnswersToServer = useCallback(
    async (options?: { force?: boolean; notifyOnRestore?: boolean }) => {
      if (!attemptIdRef.current || !studentSession || submittedRef.current) {
        return;
      }
      if (!options?.force && !dirtyRef.current) {
        return;
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        dirtyRef.current = true;
        setIsOnline(false);
        setSyncStatus("offline");
        return;
      }

      dirtyRef.current = false;
      setSyncStatus("saving");
      try {
        await cbtService.saveStudentAnswer(
          attemptIdRef.current,
          studentSession.id,
          studentSession.session_token,
          answersRef.current
        );
        setIsOnline(true);
        setSyncStatus("saved");
        if (options?.notifyOnRestore) {
          showToast("Koneksi pulih — jawaban tersinkronkan ke server.", "success");
        }
      } catch {
        dirtyRef.current = true;
        setSyncStatus("offline");
      }
    },
    [studentSession, showToast]
  );

  // Final submit handler
  const handleSubmitExam = useCallback(
    async (status: "submitted" | "disqualified" = "submitted") => {
      if (submittedRef.current || !attemptIdRef.current || !studentSession) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        const res = await cbtService.submitExamAttempt(
          attemptIdRef.current,
          studentSession.id,
          studentSession.session_token,
          answersRef.current,
          status
        );
        dirtyRef.current = false;
        try {
          localStorage.removeItem(`moes_cbt_answers_${attemptIdRef.current}`);
        } catch {
          // ignore
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        setConfirmSubmitOpen(false);
        setResult(res);
      } catch (err) {
        submittedRef.current = false;
        showToast(
          err instanceof Error ? err.message : "Gagal mengirim jawaban.",
          "danger"
        );
      } finally {
        setSubmitting(false);
      }
    },
    [studentSession, showToast]
  );

  // Countdown tick
  useEffect(() => {
    if (loading || error || result || !payload || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      void handleSubmitExam("submitted");
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(timer);
          void handleSubmitExam("submitted");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [loading, error, result, payload, secondsLeft === 0, handleSubmitExam]);

  // Layer 2 & 3 Auto-Save: 30s interval + pagehide/beforeunload
  useEffect(() => {
    if (loading || error || result) return;
    const interval = setInterval(() => {
      void syncAnswersToServer();
    }, 30000);
    const flush = () => {
      void syncAnswersToServer();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus("offline");
    };
    const onOnline = () => {
      setIsOnline(true);
      void syncAnswersToServer({ force: true, notifyOnRestore: true });
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(interval);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [loading, error, result, syncAnswersToServer]);

  // Anti-cheat violation logger
  const reportViolation = useCallback(
    async (type: string, details: string) => {
      if (submittedRef.current || !attemptIdRef.current || !studentSession || !payload) {
        return;
      }
      const now = Date.now();
      if (now - lastViolationTsRef.current < 1500) return;
      lastViolationTsRef.current = now;

      try {
        const res = await cbtService.logExamViolation(
          attemptIdRef.current,
          studentSession.id,
          studentSession.session_token,
          type,
          details,
          answersRef.current
        );
        if (res.ignored) return;
        if (res.auto_submitted) {
          submittedRef.current = true;
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          setResult({
            status: "disqualified",
            score: null,
            correct_count: null,
            total_questions: questions.length,
            show_result: false,
          });
        } else if (res.violation_count !== undefined && res.max_violations !== undefined) {
          setViolationModal({
            type,
            details,
            count: res.violation_count,
            max: res.max_violations,
          });
        }
      } catch {
        // ignore transient network errors on violation log
      }
    },
    [studentSession, payload, questions.length]
  );

  // Anti-cheat event listeners
  useEffect(() => {
    if (loading || error || result || !payload) return;
    const ac = payload.settings;
    if (!ac.anti_cheat_enabled) return;

    const onVisibility = () => {
      if (ac.detect_tab_switch && document.hidden) {
        void reportViolation("Pindah Tab / Minimize", "Siswa meninggalkan tab halaman ujian.");
      }
    };
    const onBlur = () => {
      if (!ac.detect_tab_switch) return;
      const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      const tag = document.activeElement?.tagName;
      if (!isTouch && tag !== "INPUT" && tag !== "TEXTAREA") {
        void reportViolation("Kehilangan Fokus Window", "Siswa berpindah ke jendela atau aplikasi lain.");
      }
    };
    const onFullscreen = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (ac.require_fullscreen && !fs) {
        void reportViolation("Keluar Fullscreen", "Siswa keluar dari mode layar penuh saat ujian.");
      }
    };
    const onContext = (e: MouseEvent) => e.preventDefault();
    const onCopyPaste = (e: ClipboardEvent) => {
      if (ac.block_copy_paste) {
        e.preventDefault();
        void reportViolation("Copy / Paste", `Percobaan melakukan ${e.type} pada ruang ujian.`);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ac.block_copy_paste) return;
      const key = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        ((e.ctrlKey || e.metaKey) && ["u", "c", "v", "x", "p"].includes(key))
      ) {
        e.preventDefault();
        void reportViolation("Shortcut Terlarang", `Menekan kombinasi tombol (${e.key}).`);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("contextmenu", onContext);
    document.addEventListener("copy", onCopyPaste);
    document.addEventListener("cut", onCopyPaste);
    document.addEventListener("paste", onCopyPaste);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("contextmenu", onContext);
      document.removeEventListener("copy", onCopyPaste);
      document.removeEventListener("cut", onCopyPaste);
      document.removeEventListener("paste", onCopyPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [loading, error, result, payload, reportViolation]);

  const requestFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      // ignore rejection
    }
  };

  const updateAnswer = (questionId: string, value: string) => {
    const next = { ...answers, [questionId]: value };
    if (!value) delete next[questionId];
    answersRef.current = next;
    dirtyRef.current = true;
    setAnswers(next);
    if (attemptIdRef.current) {
      try {
        localStorage.setItem(`moes_cbt_answers_${attemptIdRef.current}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    if (!isOnline) {
      setSyncStatus("offline");
    }
  };

  const toggleMultiOption = (questionId: string, letter: string) => {
    const current = (answers[questionId] || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const updated = current.includes(letter)
      ? current.filter((x) => x !== letter)
      : [...current, letter].sort();
    updateAnswer(questionId, updated.join(","));
  };

  const goToQuestion = (nextIdx: number) => {
    if (nextIdx !== currentIndex) {
      void syncAnswersToServer();
      setCurrentIndex(nextIdx);
      setInspectorOpenMobile(false);
    }
  };

  if (!browserCheck.allowed) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="mac-sheet max-w-md w-full p-6 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-danger mx-auto" />
          <h1 className="text-lg font-bold text-text">Akses Exam Browser Diperlukan</h1>
          <p className="text-sm text-text-muted">
            Ujian ini dibatasi hanya untuk Safe Exam Browser atau aplikasi Exam Browser sekolah yang terdaftar.
          </p>
          <Button onClick={() => navigate("/student")}>Kembali ke Dashboard</Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="mac-window p-8 max-w-sm w-full text-center space-y-2">
          <p className="text-sm font-semibold text-text">Menyiapkan Ruang Ujian...</p>
          <p className="text-xs text-text-muted">Menyinkronkan waktu server dan daftar soal.</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="mac-sheet max-w-md w-full p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-danger mx-auto" />
          <h1 className="text-base font-bold text-text">Tidak Dapat Membuka Ujian</h1>
          <p className="text-sm text-text-muted">{error}</p>
          <Button onClick={() => navigate("/student")}>Kembali ke Daftar Ujian</Button>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="mac-sheet max-w-md w-full p-8 text-center space-y-5">
          {result.status === "disqualified" ? (
            <>
              <ShieldAlert className="w-14 h-14 text-danger mx-auto" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-danger">
                  Ujian Dihentikan (Pelanggaran Maksimal)
                </h1>
                <p className="text-sm text-text-muted">
                  Anda melewati batas pelanggaran anti-nyontek. Jawaban terakhir telah disimpan dan sesi dikunci.
                </p>
              </div>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-14 h-14 text-success mx-auto" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-text">Ujian Berhasil Dikumpulkan</h1>
                <p className="text-sm text-text-muted">
                  Terima kasih, jawaban Anda telah tersimpan aman di server.
                </p>
              </div>
              {result.show_result && result.score !== null && (
                <div className="p-4 rounded-lg bg-accent-soft border border-accent/20 space-y-1">
                  <p className="text-xs font-semibold uppercase text-accent">Nilai Otomatis Sementara</p>
                  <p className="text-4xl font-bold text-accent mac-tabular">{result.score}</p>
                  <p className="text-xs text-text-muted mac-tabular">
                    Benar {result.correct_count} dari {result.total_questions} butir soal
                  </p>
                </div>
              )}
            </>
          )}
          <Button className="w-full" onClick={() => navigate("/student")}>
            Kembali ke Dashboard Siswa
          </Button>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
  const needFullscreenGate = Boolean(payload?.settings.require_fullscreen) && !isFullscreen;

  const navItems = questions.map((q) => ({
    id: q.id,
    answered: Boolean(answers[q.id]),
    flagged: Boolean(flagged[q.id]),
  }));

  const questionTypeLabel: Record<StudentQuestion["question_type"], string> = {
    single_choice: "Pilihan Ganda",
    multiple_choice: "Pilihan Ganda Kompleks",
    short_answer: "Isian Singkat",
    essay: "Uraian",
    essay_no_input: "Uraian (Lembar Kertas)",
  };

  return (
    <div
      className="min-h-screen bg-bg text-text flex flex-col select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <FullscreenGateOverlay
        open={needFullscreenGate}
        onActivate={() => void requestFullscreen()}
      />

      <Modal
        open={Boolean(violationModal)}
        onClose={() => {
          setViolationModal(null);
          if (payload?.settings.require_fullscreen && !document.fullscreenElement) {
            void requestFullscreen();
          }
        }}
        locked
        title="Peringatan Anti-Nyontek"
        size="sm"
        footer={
          <Button
            variant="danger"
            className="w-full"
            onClick={() => {
              setViolationModal(null);
              if (payload?.settings.require_fullscreen && !document.fullscreenElement) {
                void requestFullscreen();
              }
            }}
          >
            Saya Mengerti, Kembali ke Ujian
          </Button>
        }
      >
        {violationModal && (
          <div className="space-y-3 text-center">
            <ShieldAlert className="w-11 h-11 text-danger mx-auto" />
            <p className="text-sm text-text">
              Terdeteksi pelanggaran: <strong>{violationModal.type}</strong>
            </p>
            <p className="text-xs text-text-muted">{violationModal.details}</p>
            <div className="p-2.5 rounded-md bg-danger-soft text-danger font-bold text-xs mac-tabular">
              Pelanggaran ke-{violationModal.count} dari {violationModal.max}
            </div>
          </div>
        )}
      </Modal>

      {/* Sticky macOS Exam Toolbar */}
      <header className="mac-toolbar sticky top-0 z-30 px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 flex items-center gap-2.5">
          <img
            src={settings?.school_logo_url || "/moes-cbt-icon.png"}
            alt="Logo Moes CBT"
            className="w-7 h-7 rounded-sm object-cover border border-border shrink-0 hidden sm:block"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-xs sm:text-sm font-bold text-text truncate">
              {payload?.exam.title}
            </h1>
          <div className="flex items-center gap-2 text-[11px] text-text-muted">
            <span className="truncate">{studentSession?.full_name}</span>
            <span>•</span>
            <span
              className={`inline-flex items-center gap-1 ${
                !isOnline || syncStatus === "offline"
                  ? "text-warning font-semibold"
                  : syncStatus === "saving"
                    ? "text-accent"
                    : "text-success"
              }`}
            >
              {!isOnline || syncStatus === "offline" ? (
                <>
                  <WifiOff className="w-3 h-3" aria-hidden="true" />
                  <span>Tersimpan Lokal (Offline)</span>
                </>
              ) : syncStatus === "saving" ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3 h-3" aria-hidden="true" />
                  <span>Tersimpan</span>
                </>
              )}
            </span>
          </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          {secondsLeft !== null && <CountdownTimer secondsRemaining={secondsLeft} />}
          <Button
            size="sm"
            variant="secondary"
            className="lg:hidden"
            onClick={() => setInspectorOpenMobile((v) => !v)}
            icon={<LayoutGrid className="w-3.5 h-3.5" />}
          >
            {currentIndex + 1}/{questions.length}
          </Button>
          <Button
            size="sm"
            variant="success"
            onClick={() => setConfirmSubmitOpen(true)}
            icon={<Send className="w-3.5 h-3.5" />}
          >
            <span className="hidden sm:inline">Kumpulkan</span>
          </Button>
        </div>
      </header>

      {(!isOnline || syncStatus === "offline") && (
        <div
          role="status"
          className="bg-warning-soft border-b border-warning/30 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-warning"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Koneksi terputus — Anda tetap bisa melanjutkan ujian. Jawaban tersimpan aman di perangkat dan akan terkirim otomatis saat sinyal kembali.
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void syncAnswersToServer({ force: true, notifyOnRestore: true })}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Sinkronkan
          </Button>
        </div>
      )}

      {/* Main Content + Inspector */}
      <div className="flex-1 max-w-[1280px] w-full mx-auto p-4 sm:p-6 flex flex-col lg:flex-row gap-6 items-start">
        {/* Reading Canvas */}
        <section className="flex-1 w-full mac-window p-5 sm:p-8 space-y-6">
          {currentQuestion ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <Badge variant="accent">
                    Soal {currentIndex + 1} / {questions.length}
                  </Badge>
                  <Badge variant="neutral">
                    {questionTypeLabel[currentQuestion.question_type]}
                  </Badge>
                  <span className="text-xs text-text-muted mac-tabular">
                    Bobot: {currentQuestion.weight}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant={flagged[currentQuestion.id] ? "secondary" : "ghost"}
                  onClick={() =>
                    setFlagged((prev) => ({
                      ...prev,
                      [currentQuestion.id]: !prev[currentQuestion.id],
                    }))
                  }
                  icon={<Flag className="w-3.5 h-3.5" />}
                >
                  {flagged[currentQuestion.id] ? "Ditandai Ragu" : "Tandai Ragu"}
                </Button>
              </div>

              <div className="space-y-4">
                <RichContentRenderer content={currentQuestion.question_text} />
                {currentQuestion.question_image_url && (
                  <img
                    src={currentQuestion.question_image_url}
                    alt={`Gambar soal nomor ${currentIndex + 1}`}
                    className="max-h-80 rounded-md border border-border object-contain"
                  />
                )}
              </div>

              {/* Answer Controls by Type */}
              {currentQuestion.question_type === "single_choice" && (
                <div className="space-y-2.5" role="radiogroup" aria-label="Pilihan Jawaban">
                  {currentQuestion.optionOrder.map((letter) => {
                    const text = currentQuestion[
                      `option_${letter.toLowerCase()}` as keyof StudentQuestion
                    ] as string;
                    const img = currentQuestion[
                      `option_${letter.toLowerCase()}_image_url` as keyof StudentQuestion
                    ] as string;
                    const selected = answers[currentQuestion.id] === letter;

                    return (
                      <button
                        key={letter}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => updateAnswer(currentQuestion.id, letter)}
                        className={`w-full text-left p-3.5 rounded-md border transition flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          selected
                            ? "bg-accent-soft border-accent"
                            : "bg-surface border-border hover:bg-surface-subtle/60"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-pill flex items-center justify-center text-xs font-bold shrink-0 border ${
                            selected
                              ? "bg-accent border-accent text-on-accent"
                              : "bg-surface-subtle border-border text-text"
                          }`}
                        >
                          {letter}
                        </span>
                        <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                          {text && <RichContentRenderer content={text} className="text-sm" />}
                          {img && (
                            <img
                              src={img}
                              alt={`Gambar opsi ${letter}`}
                              className="max-h-36 rounded-sm border border-border"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.question_type === "multiple_choice" && (
                <div className="space-y-2.5" role="group" aria-label="Pilihan Jawaban Ganda">
                  <p className="text-xs font-semibold text-text-muted">
                    Pilih lebih dari satu jawaban yang benar:
                  </p>
                  {currentQuestion.optionOrder.map((letter) => {
                    const text = currentQuestion[
                      `option_${letter.toLowerCase()}` as keyof StudentQuestion
                    ] as string;
                    const img = currentQuestion[
                      `option_${letter.toLowerCase()}_image_url` as keyof StudentQuestion
                    ] as string;
                    const selectedList = (answers[currentQuestion.id] || "")
                      .split(",")
                      .map((x) => x.trim().toUpperCase());
                    const selected = selectedList.includes(letter);

                    return (
                      <button
                        key={letter}
                        type="button"
                        role="checkbox"
                        aria-checked={selected}
                        onClick={() => toggleMultiOption(currentQuestion.id, letter)}
                        className={`w-full text-left p-3.5 rounded-md border transition flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          selected
                            ? "bg-accent-soft border-accent"
                            : "bg-surface border-border hover:bg-surface-subtle/60"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-sm flex items-center justify-center text-xs font-bold shrink-0 border ${
                            selected
                              ? "bg-accent border-accent text-on-accent"
                              : "bg-surface-subtle border-border text-text"
                          }`}
                        >
                          {selected ? "✓" : letter}
                        </span>
                        <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                          {text && (
                            <div className="flex items-start gap-1.5">
                              <strong className="text-sm shrink-0">{letter}.</strong>
                              <RichContentRenderer content={text} className="text-sm" />
                            </div>
                          )}
                          {img && (
                            <img
                              src={img}
                              alt={`Gambar opsi ${letter}`}
                              className="max-h-36 rounded-sm border border-border"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.question_type === "short_answer" && (
                <div className="space-y-2 max-w-md">
                  <label className="block text-xs font-semibold text-text-muted uppercase">
                    Jawaban Singkat
                  </label>
                  <input
                    type="text"
                    value={answers[currentQuestion.id] || ""}
                    onChange={(e) => updateAnswer(currentQuestion.id, e.target.value)}
                    placeholder="Ketik jawaban singkat Anda..."
                    className="w-full h-11 px-3.5 rounded-md bg-surface border border-border-input text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent select-text"
                  />
                </div>
              )}

              {currentQuestion.question_type === "essay" && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-muted uppercase">
                    Jawaban Uraian
                  </label>
                  <textarea
                    rows={6}
                    value={answers[currentQuestion.id] || ""}
                    onChange={(e) => updateAnswer(currentQuestion.id, e.target.value)}
                    placeholder="Tuliskan penjelasan jawaban Anda secara lengkap..."
                    className="w-full p-3.5 rounded-md bg-surface border border-border-input text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent select-text"
                  />
                </div>
              )}

              {currentQuestion.question_type === "essay_no_input" && (
                <div className="p-4 rounded-md bg-warning-soft border border-warning/25 text-warning text-sm">
                  <strong>Soal Uraian Kertas:</strong> Kerjakan soal ini pada lembar jawaban kertas yang dibagikan pengawas.
                </div>
              )}

              {/* Footer Navigation */}
              <div className="pt-5 border-t border-border flex items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  disabled={currentIndex === 0}
                  onClick={() => goToQuestion(currentIndex - 1)}
                  icon={<ChevronLeft className="w-4 h-4" />}
                >
                  Sebelumnya
                </Button>

                {currentIndex < questions.length - 1 ? (
                  <Button onClick={() => goToQuestion(currentIndex + 1)}>
                    Selanjutnya
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button
                    variant="success"
                    onClick={() => setConfirmSubmitOpen(true)}
                    icon={<Send className="w-4 h-4" />}
                  >
                    Selesai & Kumpulkan
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="text-center text-sm text-text-muted py-12">
              Belum ada soal pada ujian ini.
            </p>
          )}
        </section>

        {/* Desktop Inspector + Mobile Slide Panel */}
        <div
          className={`${
            inspectorOpenMobile ? "block" : "hidden"
          } lg:block w-full lg:w-[288px] shrink-0 lg:sticky lg:top-[76px] space-y-3`}
        >
          <QuestionNavigatorGrid
            items={navItems}
            currentIndex={currentIndex}
            onSelect={goToQuestion}
          />
          <Button
            variant="success"
            className="w-full"
            onClick={() => setConfirmSubmitOpen(true)}
            icon={<Send className="w-4 h-4" />}
          >
            Kumpulkan Ujian ({answeredCount}/{questions.length})
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        onConfirm={() => void handleSubmitExam("submitted")}
        loading={submitting}
        title="Kumpulkan Ujian Sekarang?"
        message={`Anda telah menjawab ${answeredCount} dari ${questions.length} soal. Setelah dikumpulkan, jawaban tidak dapat diubah kembali.`}
        confirmLabel="Ya, Kumpulkan"
      />
    </div>
  );
}
