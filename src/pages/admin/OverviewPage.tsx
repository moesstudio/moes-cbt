import { useCallback, useEffect, useState } from "react";
import { Award, BookOpen, RefreshCw, ShieldAlert, Users } from "lucide-react";
import { cbtService } from "../../services/cbtService";
import type { Exam, OverviewStats } from "../../types/cbt";
import { Badge, Button } from "../../components/ui";

export function OverviewPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [s, ex] = await Promise.all([
        cbtService.getOverviewStats(),
        cbtService.listExams(),
      ]);
      setStats(s);
      setExams(ex);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Throttled 15s polling + throttled Supabase Realtime subscription for violations
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      void loadData();
    }, 15000);
    const unsubscribe = cbtService.subscribeViolations(() => {
      void loadData();
    });
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [autoRefresh, loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant={autoRefresh ? "success" : "neutral"} dot>
            {autoRefresh ? "Pemantauan Ter-throttle (15 dtk)" : "Pemantauan Manual"}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setAutoRefresh((v) => !v)}
          >
            {autoRefresh ? "Jeda Auto-Refresh" : "Aktifkan Auto-Refresh"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void loadData()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Muat Ulang
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="mac-window p-5 space-y-2">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-semibold uppercase">Total Siswa</span>
            <Users className="w-4 h-4 text-accent" />
          </div>
          <p className="text-2xl font-bold text-text mac-tabular">
            {loading ? "—" : stats?.total_students ?? 0}
          </p>
          <p className="text-xs text-text-muted mac-tabular">
            {stats?.locked_devices ?? 0} perangkat aktif terkunci
          </p>
        </div>

        <div className="mac-window p-5 space-y-2">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-semibold uppercase">Ujian Aktif</span>
            <BookOpen className="w-4 h-4 text-success" />
          </div>
          <p className="text-2xl font-bold text-text mac-tabular">
            {loading ? "—" : stats?.active_exams ?? 0}
          </p>
          <p className="text-xs text-text-muted mac-tabular">
            dari {stats?.total_exams ?? 0} total paket ujian
          </p>
        </div>

        <div className="mac-window p-5 space-y-2">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-semibold uppercase">Peserta & Rata-rata</span>
            <Award className="w-4 h-4 text-accent" />
          </div>
          <p className="text-2xl font-bold text-text mac-tabular">
            {loading ? "—" : stats?.avg_score ?? 0}
          </p>
          <p className="text-xs text-text-muted mac-tabular">
            {stats?.attempts_submitted ?? 0} selesai • {stats?.attempts_in_progress ?? 0} berjalan
          </p>
        </div>

        <div className="mac-window p-5 space-y-2">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-semibold uppercase">Pelanggaran</span>
            <ShieldAlert className="w-4 h-4 text-danger" />
          </div>
          <p className="text-2xl font-bold text-text mac-tabular">
            {loading ? "—" : stats?.total_violations ?? 0}
          </p>
          <p className="text-xs text-text-muted mac-tabular">
            {stats?.attempts_disqualified ?? 0} peserta didiskualifikasi
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Exams Quick Table */}
        <section className="mac-window p-5 space-y-4">
          <h2 className="text-sm font-bold text-text">Status Paket Ujian</h2>
          <div className="space-y-2.5">
            {exams.slice(0, 5).map((ex) => (
              <div
                key={ex.id}
                className="p-3 rounded-md bg-surface-subtle/60 border border-border flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text truncate">{ex.title}</p>
                  <p className="text-xs text-text-muted mac-tabular">
                    {ex.subject} • Kelas: {ex.target_class} • Token:{" "}
                    <strong className="font-mono text-text">
                      {ex.is_token_active ? ex.token : "Nonaktif"}
                    </strong>
                  </p>
                </div>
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
                  {ex.status === "active"
                    ? "Aktif"
                    : ex.status === "closed"
                      ? "Ditutup"
                      : "Draft"}
                </Badge>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Violations Feed */}
        <section className="mac-window p-5 space-y-4">
          <h2 className="text-sm font-bold text-text">Log Pelanggaran Terbaru</h2>
          {!stats || stats.recent_violations.length === 0 ? (
            <p className="text-xs text-text-muted py-6 text-center">
              Belum ada catatan pelanggaran anti-nyontek.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {stats.recent_violations.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-md bg-danger-soft/60 border border-danger/15 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-danger">
                      {v.violation_type}
                    </span>
                    <span className="text-[11px] text-text-muted mac-tabular">
                      {new Date(v.created_at).toLocaleTimeString("id-ID")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-text">
                    {v.student_name} ({v.class_name})
                  </p>
                  <p className="text-[11px] text-text-muted truncate">{v.exam_title}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
