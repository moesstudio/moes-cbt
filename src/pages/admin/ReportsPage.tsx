import { useCallback, useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Exam, ExamAttempt, Student } from "../../types/cbt";
import { Button, Select, TextInput } from "../../components/ui";

export function ReportsPage() {
  const { settings } = useApp();
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [rooms, setRooms] = useState<string[]>([]);
  const [selectedRoom, setSelectedRoom] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);

  const [proctor1, setProctor1] = useState("Pengawas Ruang 1");
  const [proctor2, setProctor2] = useState("Proktor / Teknisi CBT");
  const [notes, setNotes] = useState("Pelaksanaan ujian berjalan tertib, aman, dan lancar.");

  const loadInitial = useCallback(async () => {
    const [exList, meta, stuRes] = await Promise.all([
      cbtService.listExams(),
      cbtService.listDistinctClassesAndRooms(),
      cbtService.listStudents({ page: 1, pageSize: 1000 }),
    ]);
    setExams(exList);
    setRooms(meta.rooms);
    setStudents(stuRes.data);
    if (exList[0]) setSelectedExamId(exList[0].id);
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedExamId) return;
    void cbtService
      .listAttempts({ page: 1, pageSize: 1000, examId: selectedExamId })
      .then((res) => setAttempts(res.data));
  }, [selectedExamId]);

  const currentExam = exams.find((e) => e.id === selectedExamId);
  const filteredStudents = students.filter(
    (s) => !selectedRoom || s.exam_room === selectedRoom
  );
  const filteredIds = new Set(filteredStudents.map((s) => s.id));
  const filteredAttempts = attempts.filter((a) => filteredIds.has(a.student_id));
  const submittedCount = filteredAttempts.filter((a) => a.status === "submitted").length;
  const disqualifiedCount = filteredAttempts.filter((a) => a.status === "disqualified").length;

  return (
    <div className="space-y-6">
      <div className="mac-window p-4 space-y-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select
            label="Pilih Ujian"
            size="sm"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            options={exams.map((e) => ({ value: e.id, label: e.title }))}
          />
          <Select
            label="Ruang Ujian"
            size="sm"
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            options={[
              { value: "", label: "Semua Ruang" },
              ...rooms.map((r) => ({ value: r, label: r })),
            ]}
          />
          <TextInput
            label="Nama Pengawas"
            size="sm"
            value={proctor1}
            onChange={(e) => setProctor1(e.target.value)}
          />
          <TextInput
            label="Nama Proktor"
            size="sm"
            value={proctor2}
            onChange={(e) => setProctor2(e.target.value)}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <TextInput
            label="Catatan Kejadian Selama Ujian"
            size="sm"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button
            size="sm"
            onClick={() => window.print()}
            icon={<Printer className="w-4 h-4" />}
          >
            Cetak Berita Acara (A4)
          </Button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <section className="mac-window p-8 sm:p-10 max-w-3xl mx-auto space-y-6 print:border-none print:shadow-none print:p-0">
        <div className="flex items-center justify-center gap-4 pb-4 border-b-2 border-text">
          <img
            src={settings?.school_logo_url || "/moes-cbt-icon.png"}
            alt={`Logo ${settings?.school_name ?? "Moes CBT"}`}
            className="w-11 h-11 rounded-md object-cover border border-border shrink-0"
          />
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold uppercase tracking-wide text-text">
              BERITA ACARA PELAKSANAAN UJIAN CBT
            </h2>
            <p className="text-sm font-semibold text-text">
              {settings?.school_name ?? "SMA Negeri 1 Nusantara"} — Tahun Ajaran{" "}
              {settings?.academic_year ?? "2026/2027"}
            </p>
          </div>
        </div>

        <div className="text-sm leading-relaxed space-y-2 text-text">
          <p>
            Pada hari ini, tanggal{" "}
            <strong>{new Date().toLocaleDateString("id-ID", { dateStyle: "full" })}</strong>, telah dilaksanakan ujian berbasis komputer dengan rincian sebagai berikut:
          </p>
          <div className="grid grid-cols-[180px_1fr] gap-y-1.5 pt-2">
            <span>Judul Ujian</span>
            <strong>: {currentExam?.title ?? "-"}</strong>
            <span>Mata Pelajaran</span>
            <span>: {currentExam?.subject ?? "-"}</span>
            <span>Ruang Ujian</span>
            <span>: {selectedRoom || "Semua Ruang"}</span>
            <span>Peserta Terdaftar</span>
            <span className="mac-tabular">: {filteredStudents.length} siswa</span>
            <span>Peserta Hadir / Login</span>
            <span className="mac-tabular">: {filteredAttempts.length} siswa</span>
            <span>Selesai Normal</span>
            <span className="mac-tabular">: {submittedCount} siswa</span>
            <span>Didiskualifikasi</span>
            <span className="mac-tabular">: {disqualifiedCount} siswa</span>
          </div>
        </div>

        <div className="p-3.5 rounded-md border border-border bg-surface-subtle/40 text-sm space-y-1">
          <p className="font-semibold text-text">Catatan Kejadian:</p>
          <p className="text-text-muted">{notes}</p>
        </div>

        <div className="grid grid-cols-2 gap-8 pt-8 text-center text-sm text-text">
          <div className="space-y-16">
            <p>Pengawas Ruang,</p>
            <p className="font-bold underline">{proctor1}</p>
          </div>
          <div className="space-y-16">
            <p>Proktor / Teknisi CBT,</p>
            <p className="font-bold underline">{proctor2}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
