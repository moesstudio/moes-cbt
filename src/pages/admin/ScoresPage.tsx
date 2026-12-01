import { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, RotateCcw, Search, Unlock } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService, type AttemptSortBy } from "../../services/cbtService";
import type { AttemptStatus, Exam, ExamAttempt, Question } from "../../types/cbt";
import { exportScoresToExcel } from "../../utils/importers";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Modal,
  RichContentRenderer,
  Select,
  TextInput,
  type Column,
} from "../../components/ui";

export function ScoresPage() {
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [exams, setExams] = useState<Exam[]>([]);
  const [examFilter, setExamFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<AttemptStatus | "">("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<AttemptSortBy>("submitted_desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);

  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [gradingTarget, setGradingTarget] = useState<ExamAttempt | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [manualScores, setManualScores] = useState<Record<string, number>>({});
  const [savingGrade, setSavingGrade] = useState(false);
  const [resetTarget, setResetTarget] = useState<ExamAttempt | null>(null);
  const [reopenTarget, setReopenTarget] = useState<ExamAttempt | null>(null);
  const [reopenExtraMinutes, setReopenExtraMinutes] = useState("15");
  const [reopening, setReopening] = useState(false);

  useEffect(() => {
    void cbtService.listExams().then(setExams);
  }, []);

  const loadAttempts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cbtService.listAttempts({
        page,
        pageSize,
        examId: examFilter || undefined,
        status: statusFilter,
        search,
        sortBy,
      });
      setAttempts(res.data);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, examFilter, statusFilter, search, sortBy]);

  useEffect(() => {
    void loadAttempts();
  }, [loadAttempts]);

  const openGrading = async (attempt: ExamAttempt) => {
    setGradingTarget(attempt);
    setManualScores({ ...attempt.manual_scores });
    const qs = await cbtService.listQuestions(attempt.exam_id);
    setExamQuestions(qs);
  };

  const handleSaveGrade = async () => {
    if (!gradingTarget) return;
    setSavingGrade(true);
    try {
      const res = await cbtService.gradeEssayScores(gradingTarget.id, manualScores);
      setGradingTarget(null);
      showToast(`Nilai akhir diperbarui menjadi ${res.score}.`, "success");
      await loadAttempts();
    } finally {
      setSavingGrade(false);
    }
  };

  const handleResetAttempt = async () => {
    if (!resetTarget) return;
    await cbtService.deleteAttempt(resetTarget.id);
    setResetTarget(null);
    showToast("Sesi ujian siswa direset dan dapat mengulang ujian.", "success");
    await loadAttempts();
  };

  const handleReopenAttempt = async () => {
    if (!reopenTarget) return;
    setReopening(true);
    try {
      await cbtService.reopenAttempt(reopenTarget.id, Number(reopenExtraMinutes) || 0);
      setReopenTarget(null);
      showToast("Sesi siswa dibuka kembali dan dapat melanjutkan ujian.", "success");
      await loadAttempts();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal membuka kembali sesi siswa.",
        "danger"
      );
    } finally {
      setReopening(false);
    }
  };

  const columns: Column<ExamAttempt>[] = [
    {
      key: "student",
      header: "Peserta",
      render: (a) => (
        <div>
          <p className="font-semibold text-text">{a.student?.full_name ?? "-"}</p>
          <p className="text-[11px] text-text-muted mac-tabular">
            {a.student?.nis ?? "-"} • {a.student?.class_name ?? "-"}
          </p>
        </div>
      ),
    },
    {
      key: "exam",
      header: "Ujian",
      render: (a) => <span className="text-xs">{a.exam?.title ?? "-"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (a) =>
        a.status === "submitted" ? (
          <Badge variant="success" dot>Selesai</Badge>
        ) : a.status === "disqualified" ? (
          <Badge variant="danger" dot>Diskualifikasi</Badge>
        ) : (
          <Badge variant="warning" dot>Berjalan</Badge>
        ),
    },
    {
      key: "score",
      header: "Nilai",
      align: "right",
      render: (a) => <span className="font-bold text-text mac-tabular">{a.score}</span>,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (a) => (
        <div className="inline-flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => void openGrading(a)}>
            Detail / Koreksi
          </Button>
          {a.status !== "in_progress" && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setReopenExtraMinutes("15");
                setReopenTarget(a);
              }}
              icon={<Unlock className="w-3.5 h-3.5 text-accent" />}
            >
              Buka Kunci
            </Button>
          )}
          {isAdmin && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setResetTarget(a)}
              icon={<RotateCcw className="w-3.5 h-3.5 text-danger" />}
              aria-label="Reset attempt siswa"
            />
          )}
        </div>
      ),
    },
  ];

  const selectedExamTitle =
    exams.find((e) => e.id === examFilter)?.title ?? "Semua Ujian";

  const handleExportScores = async () => {
    setExporting(true);
    try {
      const allRes = await cbtService.listAttempts({
        page: 1,
        pageSize: 5000,
        examId: examFilter || undefined,
        status: statusFilter,
        search,
        sortBy,
      });
      exportScoresToExcel(selectedExamTitle, allRes.data);
      showToast(`${allRes.data.length} rekap nilai berhasil diexport.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengexport nilai.", "danger");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="mac-window p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <TextInput
            label="Cari Peserta"
            placeholder="NIS atau nama..."
            size="sm"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            leftIcon={<Search className="w-4 h-4" />}
          />
          <Select
            label="Filter Ujian"
            size="sm"
            value={examFilter}
            onChange={(e) => {
              setPage(1);
              setExamFilter(e.target.value);
            }}
            options={[
              { value: "", label: "Semua Ujian" },
              ...exams.map((e) => ({ value: e.id, label: e.title })),
            ]}
          />
          <Select
            label="Filter Status"
            size="sm"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value as AttemptStatus | "");
            }}
            options={[
              { value: "", label: "Semua Status" },
              { value: "submitted", label: "Selesai" },
              { value: "in_progress", label: "Sedang Berjalan" },
              { value: "disqualified", label: "Diskualifikasi" },
            ]}
          />
          <Select
            label="Urutkan"
            size="sm"
            value={sortBy}
            onChange={(e) => {
              setPage(1);
              setSortBy(e.target.value as AttemptSortBy);
            }}
            options={[
              { value: "submitted_desc", label: "Terbaru Submit" },
              { value: "score_desc", label: "Nilai Tertinggi" },
              { value: "score_asc", label: "Nilai Terendah" },
              { value: "violations_desc", label: "Pelanggaran Terbanyak" },
            ]}
          />
        </div>

        <div className="flex justify-end">
          <Button
            size="sm"
            variant="secondary"
            loading={exporting}
            disabled={total === 0}
            onClick={() => void handleExportScores()}
            icon={<FileSpreadsheet className="w-4 h-4" />}
          >
            Export Excel
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={attempts}
        rowKey={(a) => a.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={[10, 20, 50, 100]}
        totalCount={total}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPage(1);
          setPageSize(next);
        }}
        emptyTitle="Belum ada data nilai"
        emptyDescription="Nilai peserta akan muncul setelah siswa memulai atau mengumpulkan ujian."
      />

      {/* Essay Grading & Detail Modal */}
      <Modal
        open={Boolean(gradingTarget)}
        onClose={() => setGradingTarget(null)}
        title={`Detail Jawaban: ${gradingTarget?.student?.full_name ?? ""}`}
        subtitle={`Nilai saat ini: ${gradingTarget?.score ?? 0} • Pelanggaran: ${gradingTarget?.violation_count ?? 0}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGradingTarget(null)}>Tutup</Button>
            {isAdmin && (
              <Button loading={savingGrade} onClick={() => void handleSaveGrade()}>
                Simpan Koreksi Esai
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {examQuestions.map((q, idx) => {
            const ans = gradingTarget?.answers[q.id] || "—";
            const isEssay = q.question_type === "essay" || q.question_type === "essay_no_input";
            return (
              <div key={q.id} className="p-3.5 rounded-md bg-surface-subtle/60 border border-border space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-text">Soal No. {idx + 1} (Bobot {q.weight})</span>
                  {q.correct_option && <Badge variant="neutral">Kunci: {q.correct_option}</Badge>}
                </div>
                <RichContentRenderer content={q.question_text} className="text-xs" />
                <div className="p-2.5 rounded-sm bg-surface border border-border text-xs">
                  <span className="font-semibold text-text-muted">Jawaban Siswa: </span>
                  <span className="text-text">{ans}</span>
                </div>
                {isEssay && isAdmin && (
                  <TextInput
                    label={`Skor Uraian (0 – ${q.weight})`}
                    type="number"
                    size="sm"
                    value={String(manualScores[q.id] ?? 0)}
                    onChange={(e) =>
                      setManualScores((prev) => ({
                        ...prev,
                        [q.id]: Math.max(0, Math.min(q.weight, Number(e.target.value) || 0)),
                      }))
                    }
                  />
                )}
              </div>
            );
          })}
        </div>
      </Modal>

      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => !reopening && setReopenTarget(null)}
        title="Buka Kunci & Lanjutkan Ujian"
        subtitle={
          reopenTarget
            ? `${reopenTarget.student?.full_name ?? "Siswa"} • ${reopenTarget.exam?.title ?? "Ujian"}`
            : undefined
        }
        size="sm"
        locked={reopening}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReopenTarget(null)} disabled={reopening}>
              Batal
            </Button>
            <Button loading={reopening} onClick={() => void handleReopenAttempt()}>
              Buka Kunci Sesi
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <p className="text-xs text-text-muted leading-relaxed">
            Status saat ini:{" "}
            <strong className="text-text">
              {reopenTarget?.status === "disqualified" ? "Diskualifikasi" : "Selesai"}
            </strong>
            . Membuka kunci akan mereset hitungan pelanggaran menjadi 0 dan mengizinkan siswa melanjutkan dari jawaban tersimpan.
          </p>
          <Select
            label="Tambahan Waktu"
            value={reopenExtraMinutes}
            onChange={(e) => setReopenExtraMinutes(e.target.value)}
            options={[
              { value: "0", label: "0 menit (gunakan sisa waktu awal)" },
              { value: "5", label: "+5 menit" },
              { value: "10", label: "+10 menit" },
              { value: "15", label: "+15 menit" },
              { value: "30", label: "+30 menit" },
            ]}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => void handleResetAttempt()}
        variant="danger"
        title="Reset Pengerjaan Siswa?"
        message={`Reset attempt milik ${resetTarget?.student?.full_name ?? ""}? Siswa dapat mengerjakan ujian dari awal kembali.`}
        confirmLabel="Ya, Reset Attempt"
      />
    </div>
  );
}
