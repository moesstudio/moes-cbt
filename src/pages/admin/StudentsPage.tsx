import { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Student } from "../../types/cbt";
import {
  downloadStudentTemplateExcel,
  exportStudentsToExcel,
  parseExcelStudents,
} from "../../utils/importers";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  FileDropzone,
  Modal,
  Select,
  TextInput,
  type Column,
} from "../../components/ui";

export function StudentsPage() {
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [students, setStudents] = useState<Student[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [classes, setClasses] = useState<string[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [nis, setNis] = useState("");
  const [fullName, setFullName] = useState("");
  const [className, setClassName] = useState("");
  const [examRoom, setExamRoom] = useState("");
  const [pin, setPin] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const loadMeta = useCallback(async () => {
    const meta = await cbtService.listDistinctClassesAndRooms();
    setClasses(meta.classes);
    setRooms(meta.rooms);
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cbtService.listStudents({
        page,
        pageSize,
        search,
        className: classFilter || undefined,
        examRoom: roomFilter || undefined,
      });
      setStudents(res.data);
      setTotal(res.total);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal memuat siswa.", "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, classFilter, roomFilter, showToast]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const openAdd = () => {
    setEditing(null);
    setNis("");
    setFullName("");
    setClassName("");
    setExamRoom("");
    setPin("123456");
    setIsActive(true);
    setFormOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setNis(s.nis);
    setFullName(s.full_name);
    setClassName(s.class_name);
    setExamRoom(s.exam_room);
    setPin("");
    setIsActive(s.is_active);
    setFormOpen(true);
  };

  const handleSaveStudent = async () => {
    setSaving(true);
    try {
      await cbtService.upsertStudent({
        id: editing?.id,
        nis,
        full_name: fullName,
        class_name: className,
        exam_room: examRoom,
        pin: pin || undefined,
        is_active: isActive,
      });
      setFormOpen(false);
      showToast(editing ? "Data siswa diperbarui." : "Siswa baru ditambahkan.", "success");
      await Promise.all([loadMeta(), loadStudents()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyimpan siswa.", "danger");
    } finally {
      setSaving(false);
    }
  };

  const handleResetSingle = async (s: Student) => {
    const count = await cbtService.resetDeviceLock({ studentId: s.id });
    showToast(
      count > 0 ? `Kunci perangkat ${s.full_name} berhasil dilepas.` : "Perangkat sudah bebas.",
      "success"
    );
    await loadStudents();
  };

  const handleBulkReset = async () => {
    const count = await cbtService.resetDeviceLock({
      className: classFilter || undefined,
      examRoom: roomFilter || undefined,
    });
    showToast(`${count} kunci perangkat berhasil direset.`, "success");
    await loadStudents();
  };

  const handleImportFile = async (file: File) => {
    setImporting(true);
    try {
      const parsed = await parseExcelStudents(file);
      if (parsed.length === 0) {
        showToast("Tidak ada baris valid (kolom wajib: NIS, Nama Lengkap, Kelas).", "warning");
        return;
      }
      const res = await cbtService.importStudents(parsed);
      setImportOpen(false);
      showToast(
        `Import selesai: ${res.inserted} siswa baru, ${res.updated} diperbarui.`,
        "success"
      );
      await Promise.all([loadMeta(), loadStudents()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal memproses Excel.", "danger");
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await cbtService.deleteStudent(deleteTarget.id);
    setDeleteTarget(null);
    showToast("Data siswa dihapus.", "success");
    await Promise.all([loadMeta(), loadStudents()]);
  };

  const columns: Column<Student>[] = [
    {
      key: "nis",
      header: "NIS",
      render: (s) => <span className="font-mono text-xs mac-tabular">{s.nis}</span>,
    },
    {
      key: "name",
      header: "Nama Lengkap",
      render: (s) => (
        <div>
          <p className="font-semibold text-text">{s.full_name}</p>
          <p className="text-[11px] text-text-muted">
            {s.class_name} {s.exam_room ? `• ${s.exam_room}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Akun",
      render: (s) =>
        s.is_active ? (
          <Badge variant="success">Aktif</Badge>
        ) : (
          <Badge variant="neutral">Nonaktif</Badge>
        ),
    },
    {
      key: "device",
      header: "Perangkat",
      render: (s) =>
        s.active_session_token ? (
          <Badge variant="warning" dot>Terkunci</Badge>
        ) : (
          <Badge variant="neutral">Bebas</Badge>
        ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      render: (s) => (
        <div className="inline-flex items-center gap-1.5">
          {s.active_session_token && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleResetSingle(s)}
              icon={<Unlock className="w-3.5 h-3.5" />}
            >
              Reset
            </Button>
          )}
          {isAdmin && (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                Ubah
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Hapus ${s.full_name}`}
                onClick={() => setDeleteTarget(s)}
                icon={<Trash2 className="w-3.5 h-3.5 text-danger" />}
              />
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="mac-window p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <TextInput
            label="Cari NIS / Nama"
            placeholder="Ketik kata kunci..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            leftIcon={<Search className="w-4 h-4" />}
            size="sm"
          />
          <Select
            label="Filter Kelas"
            size="sm"
            value={classFilter}
            onChange={(e) => {
              setPage(1);
              setClassFilter(e.target.value);
            }}
            options={[
              { value: "", label: "Semua Kelas" },
              ...classes.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Select
            label="Filter Ruang"
            size="sm"
            value={roomFilter}
            onChange={(e) => {
              setPage(1);
              setRoomFilter(e.target.value);
            }}
            options={[
              { value: "", label: "Semua Ruang" },
              ...rooms.map((r) => ({ value: r, label: r })),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void handleBulkReset()}
            icon={<KeyRound className="w-3.5 h-3.5" />}
          >
            Reset Perangkat Massal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => exportStudentsToExcel(students)}
            icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
          >
            Export
          </Button>
          {isAdmin && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setImportOpen(true)}
                icon={<Upload className="w-3.5 h-3.5" />}
              >
                Import Excel
              </Button>
              <Button size="sm" onClick={openAdd} icon={<Plus className="w-3.5 h-3.5" />}>
                Tambah Siswa
              </Button>
            </>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={students}
        rowKey={(s) => s.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        totalCount={total}
        onPageChange={setPage}
        emptyTitle="Tidak ada siswa ditemukan"
        emptyDescription="Tambahkan siswa secara manual atau import melalui file Excel."
      />

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Ubah Data Siswa" : "Tambah Siswa Baru"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button loading={saving} onClick={() => void handleSaveStudent()}>
              Simpan
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextInput label="NIS" value={nis} onChange={(e) => setNis(e.target.value)} />
          <TextInput
            label="Nama Lengkap"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextInput
              label="Kelas"
              placeholder="XII IPA 1"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
            />
            <TextInput
              label="Ruang Ujian"
              placeholder="Ruang 01"
              value={examRoom}
              onChange={(e) => setExamRoom(e.target.value)}
            />
          </div>
          <TextInput
            label={editing ? "PIN Baru (opsional)" : "PIN Login"}
            placeholder={editing ? "Kosongkan jika tidak diubah" : "Default: 123456"}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs font-medium text-text pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded-sm"
            />
            Akun siswa aktif (dapat login ujian)
          </label>
        </div>
      </Modal>

      {/* Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Siswa dari Excel"
        subtitle="Gunakan template agar kolom NIS, Nama Lengkap, Kelas, Ruang, dan PIN terbaca otomatis."
        footer={
          <Button
            variant="secondary"
            onClick={downloadStudentTemplateExcel}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            Download Template (.xlsx)
          </Button>
        }
      >
        <FileDropzone
          label={importing ? "Memproses file Excel..." : "Pilih atau seret file .xlsx / .xls"}
          helperText="Mendukung ribuan baris siswa sekaligus."
          accept=".xlsx,.xls"
          onFileSelected={(file) => void handleImportFile(file)}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        variant="danger"
        title="Hapus Data Siswa?"
        message={`Hapus ${deleteTarget?.full_name ?? ""} (${deleteTarget?.nis ?? ""}) beserta riwayat pengerjaannya?`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}
