import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileSpreadsheet, FileText, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Exam, Question, QuestionType } from "../../types/cbt";
import {
  downloadQuestionTemplateDocx,
  downloadQuestionTemplateExcel,
  exportQuestionsToExcel,
  parseDocxQuestions,
  parseExcelQuestions,
} from "../../utils/importers";
import { compressImageToWebp } from "../../utils/media";
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  FileDropzone,
  FormulaToolbar,
  Modal,
  RichContentRenderer,
  Select,
  TextInput,
} from "../../components/ui";

const TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: "Pilihan Ganda",
  multiple_choice: "PG Kompleks",
  short_answer: "Isian Singkat",
  essay: "Uraian",
  essay_no_input: "Uraian Kertas",
};

export function QuestionsPage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [qType, setQType] = useState<QuestionType>("single_choice");
  const [qText, setQText] = useState("");
  const [qImageUrl, setQImageUrl] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [optE, setOptE] = useState("");
  const [correctOption, setCorrectOption] = useState("A");
  const [weight, setWeight] = useState("10");
  const [saving, setSaving] = useState(false);

  const [importMode, setImportMode] = useState<"docx" | "xlsx" | null>(null);
  const [importing, setImporting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);

  const loadData = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    try {
      const [exList, qs] = await Promise.all([
        cbtService.listExams(),
        cbtService.listQuestions(examId),
      ]);
      setExam(exList.find((e) => e.id === examId) ?? null);
      setQuestions(qs);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!isAdmin) {
    return (
      <AlertBanner variant="warning" title="Akses Terbatas">
        Bank soal hanya dapat dikelola oleh Administrator.
      </AlertBanner>
    );
  }

  const openAdd = () => {
    setEditing(null);
    setQType("single_choice");
    setQText("");
    setQImageUrl("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setOptE("");
    setCorrectOption("A");
    setWeight("10");
    setEditorOpen(true);
  };

  const openEdit = (q: Question) => {
    setEditing(q);
    setQType(q.question_type);
    setQText(q.question_text);
    setQImageUrl(q.question_image_url);
    setOptA(q.option_a);
    setOptB(q.option_b);
    setOptC(q.option_c);
    setOptD(q.option_d);
    setOptE(q.option_e);
    setCorrectOption(q.correct_option);
    setWeight(String(q.weight));
    setEditorOpen(true);
  };

  const handleImageUpload = async (file: File) => {
    try {
      const webp = await compressImageToWebp(file);
      const url = await cbtService.uploadMedia(webp, `question-${Date.now()}.webp`);
      setQImageUrl(url);
      showToast("Gambar soal dikompresi WebP dan diunggah.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal unggah gambar.", "danger");
    }
  };

  const handleSave = async () => {
    if (!examId || !qText.trim()) {
      showToast("Teks pertanyaan wajib diisi.", "warning");
      return;
    }
    setSaving(true);
    try {
      await cbtService.upsertQuestion({
        id: editing?.id,
        exam_id: examId,
        question_type: qType,
        question_text: qText.trim(),
        question_image_url: qImageUrl,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        option_e: optE,
        option_a_image_url: editing?.option_a_image_url ?? "",
        option_b_image_url: editing?.option_b_image_url ?? "",
        option_c_image_url: editing?.option_c_image_url ?? "",
        option_d_image_url: editing?.option_d_image_url ?? "",
        option_e_image_url: editing?.option_e_image_url ?? "",
        correct_option: correctOption.trim(),
        weight: Math.max(0.1, Number(weight) || 1),
        order_index: editing?.order_index ?? questions.length + 1,
      });
      setEditorOpen(false);
      showToast(editing ? "Soal diperbarui." : "Soal ditambahkan.", "success");
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (file: File) => {
    if (!examId || !importMode) return;
    setImporting(true);
    try {
      const items =
        importMode === "docx"
          ? await parseDocxQuestions(file, (blob, name) =>
              cbtService.uploadMedia(blob, name)
            )
          : await parseExcelQuestions(file);

      if (items.length === 0) {
        showToast("Tidak ada butir soal yang berhasil dibaca dari file.", "warning");
        return;
      }
      const added = await cbtService.importQuestions(examId, items);
      setImportMode(null);
      showToast(`${added} soal berhasil diimpor.`, "success");
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengimpor file soal.", "danger");
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await cbtService.deleteQuestion(deleteTarget.id);
    setDeleteTarget(null);
    showToast("Soal dihapus.", "success");
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="mac-window p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate("/admin/exams")}
            icon={<ArrowLeft className="w-4 h-4" />}
          >
            Kembali
          </Button>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-text truncate">
              {exam?.title ?? "Bank Soal"}
            </h2>
            <p className="text-xs text-text-muted mac-tabular">
              Total {questions.length} butir soal
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => exportQuestionsToExcel(exam?.title ?? "bank-soal", questions)}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            Export / Blanko Excel
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setImportMode("docx")}
            icon={<FileText className="w-3.5 h-3.5" />}
          >
            Import Word (.docx)
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setImportMode("xlsx")}
            icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
          >
            Import Excel
          </Button>
          <Button size="sm" onClick={openAdd} icon={<Plus className="w-3.5 h-3.5" />}>
            Tambah Soal
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">Memuat soal...</div>
      ) : questions.length === 0 ? (
        <div className="mac-window p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-text">Belum ada soal pada ujian ini</p>
          <p className="text-xs text-text-muted">
            Tambahkan soal manual atau unduh template Word (.docx) / Excel (.xlsx) untuk impor massal.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void downloadQuestionTemplateDocx()}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Template Word (.docx)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={downloadQuestionTemplateExcel}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Template Excel (.xlsx)
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <article key={q.id} className="mac-window p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <Badge variant="accent">No. {idx + 1}</Badge>
                  <Badge variant="neutral">{TYPE_LABELS[q.question_type]}</Badge>
                  <span className="text-xs text-text-muted mac-tabular">
                    Bobot: {q.weight}
                  </span>
                  {q.correct_option && (
                    <Badge variant="success">Kunci: {q.correct_option}</Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => openEdit(q)}>
                    Ubah
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Hapus soal ${idx + 1}`}
                    onClick={() => setDeleteTarget(q)}
                    icon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
                  />
                </div>
              </div>

              <RichContentRenderer content={q.question_text} className="text-sm" />
              {q.question_image_url && (
                <img
                  src={q.question_image_url}
                  alt={`Ilustrasi soal ${idx + 1}`}
                  className="max-h-48 rounded-md border border-border"
                />
              )}

              {(q.question_type === "single_choice" || q.question_type === "multiple_choice") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs pt-1">
                  {(["A", "B", "C", "D", "E"] as const).map((letter) => {
                    const val = q[`option_${letter.toLowerCase()}` as keyof Question] as string;
                    if (!val) return null;
                    return (
                      <div key={letter} className="p-2 rounded-sm bg-surface-subtle/60 border border-border flex gap-1.5">
                        <strong>{letter}.</strong>
                        <RichContentRenderer content={val} className="text-xs" />
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Question Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Ubah Butir Soal" : "Tambah Butir Soal"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>Batal</Button>
            <Button loading={saving} onClick={() => void handleSave()}>Simpan Soal</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Tipe Soal"
              value={qType}
              onChange={(e) => setQType(e.target.value as QuestionType)}
              options={[
                { value: "single_choice", label: "Pilihan Ganda (Single)" },
                { value: "multiple_choice", label: "PG Kompleks (Multi)" },
                { value: "short_answer", label: "Isian Singkat" },
                { value: "essay", label: "Uraian (Ketik)" },
                { value: "essay_no_input", label: "Uraian Kertas" },
              ]}
            />
            <TextInput
              label="Bobot Nilai"
              type="number"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </div>

          <FormulaToolbar onInsert={(snippet) => setQText((p) => `${p} ${snippet}`)} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-text">Teks Soal (KaTeX / Arab / Jawa)</label>
              <textarea
                rows={5}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                className="w-full p-3 rounded-md bg-surface border border-border-input text-xs font-mono outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-text block">Pratinjau Render</span>
              <div className="p-3 rounded-md bg-surface-subtle/50 border border-border min-h-[120px]">
                <RichContentRenderer content={qText || "Pratinjau soal akan muncul di sini..."} className="text-sm" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-subtle border border-border text-xs font-medium cursor-pointer hover:bg-accent-soft">
              <ImageIcon className="w-3.5 h-3.5" />
              Unggah Gambar Soal (Auto-WebP)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) void handleImageUpload(e.target.files[0]);
                }}
              />
            </label>
            {qImageUrl && (
              <Button size="sm" variant="ghost" onClick={() => setQImageUrl("")}>
                Hapus Gambar
              </Button>
            )}
          </div>

          {(qType === "single_choice" || qType === "multiple_choice") && (
            <div className="space-y-2">
              <TextInput label="Opsi A" size="sm" value={optA} onChange={(e) => setOptA(e.target.value)} />
              <TextInput label="Opsi B" size="sm" value={optB} onChange={(e) => setOptB(e.target.value)} />
              <TextInput label="Opsi C" size="sm" value={optC} onChange={(e) => setOptC(e.target.value)} />
              <TextInput label="Opsi D" size="sm" value={optD} onChange={(e) => setOptD(e.target.value)} />
              <TextInput label="Opsi E (opsional)" size="sm" value={optE} onChange={(e) => setOptE(e.target.value)} />
            </div>
          )}

          {qType !== "essay" && qType !== "essay_no_input" && (
            <TextInput
              label={
                qType === "multiple_choice"
                  ? "Kunci Jawaban (pisahkan koma, misal: A, C, D)"
                  : qType === "short_answer"
                    ? "Kunci Jawaban Singkat"
                    : "Kunci Jawaban (A/B/C/D/E)"
              }
              value={correctOption}
              onChange={(e) => setCorrectOption(e.target.value)}
            />
          )}
        </div>
      </Modal>

      {/* Import Modal */}
      <Modal
        open={Boolean(importMode)}
        onClose={() => setImportMode(null)}
        title={importMode === "docx" ? "Import Soal dari Word (.docx)" : "Import Soal dari Excel (.xlsx)"}
        subtitle={
          importMode === "docx"
            ? "Mendukung format nomor 1., opsi A.–E., KUNCI:, BOBOT:, TIPE:, beserta gambar tertanam."
            : "Gunakan kolom: Soal, Tipe, A, B, C, D, E, Kunci, Bobot."
        }
        footer={
          importMode === "docx" ? (
            <Button
              variant="secondary"
              onClick={() => void downloadQuestionTemplateDocx()}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Download Template Word (.docx)
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={downloadQuestionTemplateExcel}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Download Template Excel (.xlsx)
            </Button>
          )
        }
      >
        <FileDropzone
          label={
            importing
              ? "Mengurai soal & mengompresi gambar..."
              : `Seret file ${importMode === "docx" ? ".docx" : ".xlsx"} ke sini`
          }
          accept={importMode === "docx" ? ".docx" : ".xlsx,.xls"}
          onFileSelected={(file) => void handleImportFile(file)}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        variant="danger"
        title="Hapus Butir Soal?"
        message="Soal yang dihapus tidak dapat dikembalikan."
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}
