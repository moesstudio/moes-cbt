import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, CalendarClock, Copy, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Exam, ExamStatus } from "../../types/cbt";
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Modal,
  Select,
  TextInput,
  type Column,
} from "../../components/ui";

function generateToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function toDateTimeLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocalInput(val: string): string | null {
  const clean = val.trim();
  if (!clean) return null;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatScheduleLabel(startAt: string | null, endAt: string | null): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  if (startAt && endAt) return `${fmt(startAt)} – ${fmt(endAt)}`;
  if (startAt) return `Mulai ${fmt(startAt)}`;
  if (endAt) return `Batas ${fmt(endAt)}`;
  return "";
}

export function ExamsPage() {
  const navigate = useNavigate();
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [exams, setExams] = useState<Exam[]>([]);
  const [availableClasses, setAvailableClasses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [targetClass, setTargetClass] = useState("Semua");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [defaultQuestionWeight, setDefaultQuestionWeight] = useState("1");
  const [token, setToken] = useState(generateToken());
  const [isTokenActive, setIsTokenActive] = useState(true);
  const [status, setStatus] = useState<ExamStatus>("draft");
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [maxViolations, setMaxViolations] = useState("3");
  const [showResult, setShowResult] = useState(true);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      const [examList, meta] = await Promise.all([
        cbtService.listExams(),
        cbtService.listDistinctClassesAndRooms().catch(() => ({ classes: [], rooms: [] })),
      ]);
      setExams(examList);
      setAvailableClasses(meta.classes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  if (!isAdmin) {
    return (
      <AlertBanner variant="warning" title="Akses Terbatas">
        Menu pengelolaan ujian dan bank soal hanya dapat diakses oleh Administrator.
      </AlertBanner>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setSubject("");
    setTargetClass("Semua");
    setDescription("");
    setDurationMinutes("60");
    setDefaultQuestionWeight("1");
    setToken(generateToken());
    setIsTokenActive(true);
    setStatus("draft");
    setShuffleQuestions(true);
    setShuffleOptions(true);
    setMaxViolations("3");
    setShowResult(true);
    setStartAt("");
    setEndAt("");
    setFormOpen(true);
  };

  const openEdit = (ex: Exam) => {
    setEditing(ex);
    setTitle(ex.title);
    setSubject(ex.subject);
    setTargetClass(ex.target_class);
    setDescription(ex.description);
    setDurationMinutes(String(ex.duration_minutes));
    setDefaultQuestionWeight(String(ex.default_question_weight ?? 1));
    setToken(ex.token);
    setIsTokenActive(ex.is_token_active);
    setStatus(ex.status);
    setShuffleQuestions(ex.shuffle_questions);
    setShuffleOptions(ex.shuffle_options);
    setMaxViolations(String(ex.max_violations));
    setShowResult(ex.show_result);
    setStartAt(toDateTimeLocalInput(ex.start_at));
    setEndAt(toDateTimeLocalInput(ex.end_at));
    setFormOpen(true);
  };

  const handleCopyToken = async (value: string) => {
    const clean = value.trim().toUpperCase();
    if (!clean) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean);
      }
      showToast(`Token ${clean} berhasil disalin.`, "success");
    } catch {
      showToast(`Token ujian: ${clean}`, "info");
    }
  };

  const toggleTargetClassChip = (cls: string) => {
    if (cls === "Semua") {
      setTargetClass("Semua");
      return;
    }
    const current = targetClass
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && s.toLowerCase() !== "semua");
    const exists = current.some((c) => c.toLowerCase() === cls.toLowerCase());
    const next = exists
      ? current.filter((c) => c.toLowerCase() !== cls.toLowerCase())
      : [...current, cls];
    setTargetClass(next.length > 0 ? next.join(", ") : "Semua");
  };

  const handleSave = async () => {
    if (!title.trim() || !subject.trim()) {
      showToast("Judul ujian dan mata pelajaran wajib diisi.", "warning");
      return;
    }
    const parsedStart = fromDateTimeLocalInput(startAt);
    const parsedEnd = fromDateTimeLocalInput(endAt);
    if (
      parsedStart &&
      parsedEnd &&
      new Date(parsedEnd).getTime() <= new Date(parsedStart).getTime()
    ) {
      showToast("Jadwal selesai harus lebih besar dari jadwal mulai.", "warning");
      return;
    }

    setSaving(true);
    try {
      await cbtService.upsertExam(
        {
          id: editing?.id,
          title: title.trim(),
          subject: subject.trim(),
          target_class: targetClass.trim() || "Semua",
          description: description.trim(),
          duration_minutes: Math.max(0, Number(durationMinutes) || 0),
          default_question_weight: Math.max(0.1, Number(defaultQuestionWeight) || 1),
          token: token.trim().toUpperCase() || generateToken(),
          is_token_active: isTokenActive,
          status,
          shuffle_questions: shuffleQuestions,
          shuffle_options: shuffleOptions,
          max_violations: Math.max(1, Number(maxViolations) || 3),
          show_result: showResult,
          start_at: parsedStart,
          end_at: parsedEnd,
        },
        staffSession.user.id
      );
      setFormOpen(false);
      showToast(editing ? "Ujian diperbarui." : "Ujian baru dibuat.", "success");
      await loadExams();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan ujian.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (ex: Exam) => {
    setDuplicatingId(ex.id);
    try {
      await cbtService.duplicateExam(ex.id);
      showToast("Paket ujian berhasil diduplikasi sebagai Draft beserta seluruh soalnya.", "success");
      await loadExams();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menduplikasi paket ujian.", "danger");
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await cbtService.deleteExam(deleteTarget.id);
    setDeleteTarget(null);
    showToast("Paket ujian dihapus.", "success");
    await loadExams();
  };

  const columns: Column<Exam>[] = [
    {
      key: "title",
      header: "Paket Ujian",
      render: (ex) => {
        const scheduleLabel = formatScheduleLabel(ex.start_at, ex.end_at);
        return (
          <div>
            <p className="font-semibold text-text">{ex.title}</p>
            <p className="text-xs text-text-muted">
              {ex.subject} • Kelas: {ex.target_class} •{" "}
              {ex.duration_minutes > 0 ? `${ex.duration_minutes} mnt` : "Tanpa batas waktu"} • Bobot:{" "}
              <span className="mac-tabular font-medium">{ex.default_question_weight ?? 1}</span>
            </p>
            {scheduleLabel && (
              <p className="text-[11px] text-accent inline-flex items-center gap-1 mt-0.5 mac-tabular">
                <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{scheduleLabel}</span>
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "token",
      header: "Token",
      render: (ex) =>
        ex.is_token_active ? (
          <button
            type="button"
            title={`Salin token ${ex.token}`}
            onClick={() => void handleCopyToken(ex.token)}
            className="inline-flex items-center gap-1.5 font-mono font-bold text-xs px-2 py-0.5 rounded-sm bg-surface-subtle border border-border hover:border-accent hover:text-accent transition cursor-pointer"
          >
            <span>{ex.token}</span>
            <Copy className="w-3 h-3 text-text-muted" aria-hidden="true" />
          </button>
        ) : (
          <span className="text-xs text-text-muted">Tanpa Token</span>
        ),
    },
    {
      key: "questions",
      header: "Soal",
      align: "center",
      render: (ex) => <span className="font-semibold mac-tabular">{ex.question_count ?? 0}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (ex) => (
        <Badge
          variant={
            ex.status === "active"
              ? "success"
              : ex.status === "closed"
                ? "danger"
                : "neutral"
          }
          dot
        >
          {ex.status === "active" ? "Aktif" : ex.status === "closed" ? "Ditutup" : "Draft"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (ex) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/admin/exams/${ex.id}/questions`)}
            icon={<BookOpen className="w-3.5 h-3.5" />}
          >
            Kelola Soal
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEdit(ex)}>
            Ubah
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Duplikat ${ex.title}`}
            loading={duplicatingId === ex.id}
            onClick={() => void handleDuplicate(ex)}
            icon={<Copy className="w-3.5 h-3.5" />}
          >
            Duplikat
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Hapus ${ex.title}`}
            onClick={() => setDeleteTarget(ex)}
            icon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="mac-window p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-muted">
          Buat paket ujian, aktifkan token, lalu kelola soal secara manual atau import Word (.docx) & Excel.
        </p>
        <Button size="sm" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
          Buat Ujian Baru
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={exams}
        rowKey={(e) => e.id}
        loading={loading}
        emptyTitle="Belum ada paket ujian"
        emptyDescription="Klik Buat Ujian Baru untuk mulai membuat jadwal dan bank soal."
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Ubah Pengaturan Ujian" : "Buat Paket Ujian Baru"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button loading={saving} onClick={() => void handleSave()}>Simpan Ujian</Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <TextInput label="Judul Ujian" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput label="Mata Pelajaran" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <TextInput
              label="Target Kelas"
              placeholder="Semua atau XII IPA 1, XII IPA 2"
              value={targetClass}
              onChange={(e) => setTargetClass(e.target.value)}
            />
          </div>
          {availableClasses.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-text-muted block">
                Pilih cepat Target Kelas dari data siswa:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {["Semua", ...availableClasses].map((cls) => {
                  const selectedTokens = targetClass
                    .split(",")
                    .map((s) => s.trim().toLowerCase())
                    .filter(Boolean);
                  const active =
                    cls === "Semua"
                      ? selectedTokens.length === 0 || selectedTokens.includes("semua")
                      : selectedTokens.includes(cls.toLowerCase());
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => toggleTargetClassChip(cls)}
                      className={`px-2.5 py-1 rounded-pill text-[11px] font-medium border transition cursor-pointer ${
                        active
                          ? "bg-accent-soft text-accent border-accent/40 font-semibold"
                          : "bg-surface-subtle text-text-muted border-border hover:text-text"
                      }`}
                    >
                      {cls}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <TextInput
            label="Deskripsi Singkat"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <TextInput
              label="Durasi (Menit)"
              type="number"
              helperText="0 = tanpa batas waktu"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
            <TextInput
              label="Bobot per Soal"
              type="number"
              step="0.5"
              min="0.1"
              helperText="Berlaku untuk seluruh soal pada ujian ini"
              value={defaultQuestionWeight}
              onChange={(e) => setDefaultQuestionWeight(e.target.value)}
            />
            <TextInput
              label="Batas Pelanggaran"
              type="number"
              helperText="Sebelum auto-diskualifikasi"
              value={maxViolations}
              onChange={(e) => setMaxViolations(e.target.value)}
            />
            <Select
              label="Status Ujian"
              value={status}
              onChange={(e) => setStatus(e.target.value as ExamStatus)}
              options={[
                { value: "draft", label: "Draft (Tersembunyi)" },
                { value: "active", label: "Aktif" },
                { value: "closed", label: "Ditutup" },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="Jadwal Mulai (Opsional)"
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              />
              <TextInput
                label="Jadwal Selesai (Opsional)"
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
              />
            </div>
            {(startAt || endAt) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setStartAt("");
                    setEndAt("");
                  }}
                  className="text-[11px] font-medium text-text-muted hover:text-accent cursor-pointer"
                >
                  Kosongkan jadwal (buka manual)
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            <div className="flex-1 min-w-0">
              <TextInput
                label="Token Akses Ujian"
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                className="shrink-0 whitespace-nowrap"
                onClick={() => void handleCopyToken(token)}
                icon={<Copy className="w-3.5 h-3.5" />}
              >
                Salin
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="shrink-0 whitespace-nowrap"
                onClick={() => setToken(generateToken())}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Acak Token
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isTokenActive} onChange={(e) => setIsTokenActive(e.target.checked)} />
              Wajibkan token saat mulai ujian
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={showResult} onChange={(e) => setShowResult(e.target.checked)} />
              Tampilkan nilai ke siswa setelah submit
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={shuffleQuestions} onChange={(e) => setShuffleQuestions(e.target.checked)} />
              Acak urutan soal (deterministik per siswa)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={shuffleOptions} onChange={(e) => setShuffleOptions(e.target.checked)} />
              Acak urutan opsi A–E
            </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        variant="danger"
        title="Hapus Paket Ujian?"
        message={`Hapus ujian "${deleteTarget?.title ?? ""}" beserta seluruh soal dan nilai pesertanya?`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}
