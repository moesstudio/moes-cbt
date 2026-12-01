import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Exam, Violation } from "../../types/cbt";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Select,
  type Column,
} from "../../components/ui";

export function ViolationsPage() {
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [exams, setExams] = useState<Exam[]>([]);
  const [examFilter, setExamFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [violations, setViolations] = useState<Violation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [clearOpen, setClearOpen] = useState(false);

  useEffect(() => {
    void cbtService.listExams().then(setExams);
  }, []);

  const loadViolations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cbtService.listViolations({
        page,
        pageSize,
        examId: examFilter || undefined,
        violationType: typeFilter || undefined,
      });
      setViolations(res.data);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, examFilter, typeFilter]);

  useEffect(() => {
    void loadViolations();
  }, [loadViolations]);

  useEffect(() => {
    return cbtService.subscribeViolations(() => {
      void loadViolations();
    });
  }, [loadViolations]);

  const handleClear = async () => {
    await cbtService.clearViolations();
    setClearOpen(false);
    showToast("Seluruh log pelanggaran dibersihkan.", "success");
    await loadViolations();
  };

  const columns: Column<Violation>[] = [
    {
      key: "time",
      header: "Waktu",
      render: (v) => (
        <span className="text-xs font-mono mac-tabular text-text-muted">
          {new Date(v.created_at).toLocaleString("id-ID")}
        </span>
      ),
    },
    {
      key: "student",
      header: "Peserta",
      render: (v) => (
        <div>
          <p className="font-semibold text-text">{v.student_name}</p>
          <p className="text-[11px] text-text-muted">
            {v.nis} • {v.class_name}
          </p>
        </div>
      ),
    },
    {
      key: "exam",
      header: "Ujian",
      render: (v) => <span className="text-xs">{v.exam_title}</span>,
    },
    {
      key: "type",
      header: "Pelanggaran",
      render: (v) => (
        <div className="space-y-0.5">
          <Badge variant="danger">{v.violation_type}</Badge>
          {v.details && <p className="text-[11px] text-text-muted">{v.details}</p>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="mac-window p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-xl">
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
            label="Jenis Pelanggaran"
            size="sm"
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            options={[
              { value: "", label: "Semua Jenis" },
              { value: "Pindah Tab / Minimize", label: "Pindah Tab / Minimize" },
              { value: "Kehilangan Fokus Window", label: "Kehilangan Fokus Window" },
              { value: "Keluar Fullscreen", label: "Keluar Fullscreen" },
              { value: "Copy / Paste", label: "Copy / Paste" },
              { value: "Shortcut Terlarang", label: "Shortcut Terlarang" },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void loadViolations()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Muat Ulang
          </Button>
          {isAdmin && (
            <Button
              size="sm"
              variant="danger"
              disabled={total === 0}
              onClick={() => setClearOpen(true)}
              icon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Bersihkan Log
            </Button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={violations}
        rowKey={(v) => v.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={[10, 25, 50, 100]}
        totalCount={total}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPage(1);
          setPageSize(next);
        }}
        emptyTitle="Log pelanggaran bersih"
        emptyDescription="Belum ada pelanggaran anti-nyontek yang tercatat."
      />

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => void handleClear()}
        variant="danger"
        title="Bersihkan Semua Log Pelanggaran?"
        message="Seluruh catatan riwayat pelanggaran anti-nyontek akan dihapus permanen."
        confirmLabel="Ya, Bersihkan"
      />
    </div>
  );
}
