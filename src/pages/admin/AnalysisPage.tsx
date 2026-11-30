import { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { cbtService } from "../../services/cbtService";
import type { Exam, ItemAnalysisResult } from "../../types/cbt";
import { exportItemAnalysisToExcel } from "../../utils/importers";
import { Badge, Button, Select } from "../../components/ui";

export function AnalysisPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [analysis, setAnalysis] = useState<ItemAnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void cbtService.listExams().then((list) => {
      setExams(list);
      if (list[0]) setSelectedExamId(list[0].id);
      else setLoading(false);
    });
  }, []);

  const loadAnalysis = useCallback(async () => {
    if (!selectedExamId) return;
    setLoading(true);
    try {
      setAnalysis(await cbtService.getItemAnalysis(selectedExamId));
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  const currentExam = exams.find((e) => e.id === selectedExamId);

  return (
    <div className="space-y-5">
      <div className="mac-window p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="max-w-md w-full">
          <Select
            label="Pilih Paket Ujian"
            size="sm"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            options={exams.map((e) => ({ value: e.id, label: e.title }))}
          />
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!analysis || analysis.items.length === 0}
          onClick={() =>
            analysis &&
            exportItemAnalysisToExcel(currentExam?.title ?? "Ujian", analysis)
          }
          icon={<FileSpreadsheet className="w-4 h-4" />}
        >
          Export Analisis Excel
        </Button>
      </div>

      {loading ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">
          Menghitung analisis butir soal di server...
        </div>
      ) : !analysis || analysis.total_attempts === 0 ? (
        <div className="mac-window p-10 text-center space-y-1">
          <p className="text-sm font-semibold text-text">Belum ada peserta yang selesai</p>
          <p className="text-xs text-text-muted">
            Analisis kesukaran dan distribusi jawaban A–E muncul setelah minimal 1 peserta mengumpulkan ujian.
          </p>
        </div>
      ) : (
        <div className="mac-window overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-subtle/50 flex items-center justify-between text-xs">
            <span className="font-semibold text-text">
              Total Sampel Peserta Selesai: {analysis.total_attempts}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-subtle/70 border-b border-border text-text-muted uppercase">
                  <th className="px-4 py-3">No</th>
                  <th className="px-4 py-3">Ringkasan Soal</th>
                  <th className="px-4 py-3">Kunci</th>
                  <th className="px-4 py-3 text-right">% Benar</th>
                  <th className="px-4 py-3">Kesukaran</th>
                  <th className="px-4 py-3">Distribusi Opsi (A–E)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {analysis.items.map((item, idx) => {
                  const pct =
                    analysis.total_attempts > 0
                      ? Math.round((item.correct_count / analysis.total_attempts) * 1000) / 10
                      : 0;
                  const level = pct >= 70 ? "Mudah" : pct >= 35 ? "Sedang" : "Sukar";
                  return (
                    <tr key={item.question_id} className="hover:bg-surface-subtle/30">
                      <td className="px-4 py-3 font-bold mac-tabular">{idx + 1}</td>
                      <td className="px-4 py-3 max-w-xs truncate">
                        {item.question_text.replace(/<[^>]+>/g, "")}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">
                        {item.correct_option || "-"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold mac-tabular">{pct}%</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            level === "Mudah"
                              ? "success"
                              : level === "Sedang"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {level}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 mac-tabular">
                          {(["A", "B", "C", "D", "E"] as const).map((opt) => (
                            <span
                              key={opt}
                              className="px-1.5 py-0.5 rounded-sm bg-surface-subtle border border-border"
                            >
                              {opt}:{item.option_counts[opt]}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
