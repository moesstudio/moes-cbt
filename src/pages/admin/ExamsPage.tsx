import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Copy, Plus, RefreshCw, Trash2 } from "lucide-react";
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

export function ExamsPage() {
  const navigate = useNavigate();
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [exams, setExams] = useState<Exam[]>([]);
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
  const [token, setToken] = useState(generateToken());
  const [isTokenActive, setIsTokenActive] = useState(true);
  const [status, setStatus] = useState<ExamStatus>("draft");
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [maxViolations, setMaxViolations] = useState("3");
  const [showResult, setShowResult] = useState(true);

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      setExams(await cbtService.listExams());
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
    setToken(generateToken());
    setIsTokenActive(true);
    setStatus("draft");
    setShuffleQuestions(true);
    setShuffleOptions(true);
    setMaxViolations("3");
    setShowResult(true);
    setFormOpen(true);
  };

  const openEdit = (ex: Exam) => {
    setEditing(ex);
    setTitle(ex.title);
    setSubject(ex.subject);
    setTargetClass(ex.target_class);
    setDescription(ex.description);
    setDurationMinutes(String(ex.duration_minutes));
    setToken(ex.token);
    setIsTokenActive(ex.is_token_active);
    setStatus(ex.status);
    setShuffleQuestions(ex.shuffle_questions);
    setShuffleOptions(ex.shuffle_options);
    setMaxViolations(String(ex.max_violations));
    setShowResult(ex.show_result);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!title.trim() || !subject.trim()) {
      showToast("Judul ujian dan mata pelajaran wajib diisi.", "warning");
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
          token: token.trim().toUpperCase() || generateToken(),
          is_token_active: isTokenActive,
          status,
          shuffle_questions: shuffleQuestions,
          shuffle_options: shuffleOptions,
          max_violations: Math.max(1, Number(maxViolations) || 3),
          show_result: showResult,
          start_at: editing?.start_at ?? null,
          end_at: editing?.end_at ?? null,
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
      render: (ex) => (
        <div>
          <p className="font-semibold text-text">{ex.title}</p>
          <p className="text-xs text-text-muted">
            {ex.subject} • Kelas: {ex.target_class} • {ex.duration_minutes} mnt
          </p>
        </div>
      ),
    },
    {
      key: "token",
      header: "Token",
      render: (ex) =>
        ex.is_token_active ? (
          <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-sm bg-surface-subtle border border-border">
            {ex.token}
          </span>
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
          <TextInput
            label="Deskripsi Singkat"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TextInput
              label="Durasi (Menit)"
              type="number"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
            <TextInput
              label="Batas Pelanggaran"
              type="number"
              value={maxViolations}
              onChange={(e) => setMaxViolations(e.target.value)}
            />
            <Select
              label="Status Ujian"
              value={status}
              onChange={(e) => setStatus(e.target.value as ExamStatus)}
              options={[
                { value: "draft", label: "Draft (Tersembunyi)" },
                { value: "active", label: "Aktif (Dapat Dikerjakan)" },
                { value: "closed", label: "Ditutup" },
              ]}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            <TextInput
              label="Token Akses Ujian"
              value={token}
              onChange={(e) => setToken(e.target.value.toUpperCase())}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => setToken(generateToken())}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Acak Token
            </Button>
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
