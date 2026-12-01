import { useCallback, useEffect, useMemo, useState } from "react";
import { DoorOpen, Search, Users } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Student } from "../../types/cbt";
import { Badge, Button, Modal, Select, TextInput } from "../../components/ui";

type RoomStudentSortBy = "name_asc" | "name_desc" | "nis_asc" | "nis_desc" | "class_asc";

export function RoomsPage() {
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState("");
  const [sortBy, setSortBy] = useState<RoomStudentSortBy>("name_asc");
  const [previewLimit, setPreviewLimit] = useState(10);
  const [assignSearch, setAssignSearch] = useState("");
  const [assignLimit, setAssignLimit] = useState(50);
  const [assignOpen, setAssignOpen] = useState(false);
  const [targetRoom, setTargetRoom] = useState("Ruang 01");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cbtService.listStudents({ page: 1, pageSize: 2000, sortBy });
      setStudents(res.data);
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const compareStudents = useCallback(
    (a: Student, b: Student) => {
      switch (sortBy) {
        case "name_desc":
          return b.full_name.localeCompare(a.full_name) || a.nis.localeCompare(b.nis);
        case "nis_asc":
          return a.nis.localeCompare(b.nis, undefined, { numeric: true });
        case "nis_desc":
          return b.nis.localeCompare(a.nis, undefined, { numeric: true });
        case "class_asc":
          return a.class_name.localeCompare(b.class_name) || a.full_name.localeCompare(b.full_name);
        case "name_asc":
        default:
          return a.full_name.localeCompare(b.full_name) || a.nis.localeCompare(b.nis);
      }
    },
    [sortBy]
  );

  const classes = Array.from(new Set(students.map((s) => s.class_name))).sort();
  const roomGroups = useMemo(() => {
    const groups = students.reduce<Record<string, Student[]>>((acc, s) => {
      const key = s.exam_room || "Belum Ditugaskan";
      if (!acc[key]) acc[key] = [];
      acc[key].push(s);
      return acc;
    }, {});
    for (const list of Object.values(groups)) {
      list.sort(compareStudents);
    }
    return groups;
  }, [students, compareStudents]);

  const filteredForAssign = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter && s.class_name !== classFilter) return false;
        if (q && !s.nis.toLowerCase().includes(q) && !s.full_name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort(compareStudents);
  }, [students, classFilter, assignSearch, compareStudents]);

  const visibleForAssign =
    assignLimit > 0 ? filteredForAssign.slice(0, assignLimit) : filteredForAssign;

  const handleAssign = async () => {
    if (!targetRoom.trim() || selectedIds.length === 0) {
      showToast("Pilih minimal 1 siswa dan isi nama ruang.", "warning");
      return;
    }
    setSaving(true);
    try {
      const updated = await cbtService.assignStudentsRoom(selectedIds, targetRoom);
      setAssignOpen(false);
      setSelectedIds([]);
      showToast(`${updated} siswa dipindahkan ke ${targetRoom}.`, "success");
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="mac-window p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-text">Distribusi Ruang Ujian</h2>
          <p className="text-xs text-text-muted">
            Kelompokkan peserta per ruang untuk pencetakan Kartu Peserta & Berita Acara.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label="Urutkan Siswa"
            size="sm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as RoomStudentSortBy)}
            options={[
              { value: "name_asc", label: "Nama A–Z" },
              { value: "name_desc", label: "Nama Z–A" },
              { value: "nis_asc", label: "NIS Terkecil" },
              { value: "nis_desc", label: "NIS Terbesar" },
              { value: "class_asc", label: "Kelas & Nama" },
            ]}
          />
          <Select
            label="Tampilkan per Ruang"
            size="sm"
            value={String(previewLimit)}
            onChange={(e) => setPreviewLimit(Number(e.target.value))}
            options={[
              { value: "6", label: "6 siswa" },
              { value: "10", label: "10 siswa" },
              { value: "20", label: "20 siswa" },
              { value: "50", label: "50 siswa" },
              { value: "0", label: "Semua siswa" },
            ]}
          />
          {isAdmin && (
            <Button
              size="sm"
              onClick={() => {
                setSelectedIds([]);
                setAssignSearch("");
                setAssignOpen(true);
              }}
              icon={<DoorOpen className="w-4 h-4" />}
            >
              Atur Ruang Siswa
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="mac-window p-5 h-32 animate-pulse bg-surface-subtle/40" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(roomGroups)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([room, list]) => {
              const roomClasses = Array.from(new Set(list.map((s) => s.class_name))).sort();
              return (
                <div key={room} className="mac-window p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <DoorOpen className="w-4 h-4 text-accent" />
                      <h3 className="text-base font-bold text-text">{room}</h3>
                    </div>
                    <Badge variant="accent">
                      <Users className="w-3 h-3 mr-1" />
                      {list.length} siswa
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {roomClasses.map((c) => (
                      <Badge key={c} variant="neutral">{c}</Badge>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-border text-xs text-text-muted max-h-48 overflow-y-auto space-y-1">
                    {(previewLimit > 0 ? list.slice(0, previewLimit) : list).map((s) => (
                      <p key={s.id} className="truncate">
                        {s.nis} — {s.full_name}
                      </p>
                    ))}
                    {previewLimit > 0 && list.length > previewLimit && (
                      <p className="font-semibold text-text">+{list.length - previewLimit} siswa lainnya</p>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Tugaskan Siswa ke Ruang Ujian"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignOpen(false)}>Batal</Button>
            <Button loading={saving} onClick={() => void handleAssign()}>
              Simpan Penugasan ({selectedIds.length})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TextInput
              label="Nama Ruang Tujuan"
              placeholder="Ruang 01 / Lab Komputer A"
              value={targetRoom}
              onChange={(e) => setTargetRoom(e.target.value)}
              size="sm"
            />
            <Select
              label="Filter Kelas"
              size="sm"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              options={[
                { value: "", label: "Semua Kelas" },
                ...classes.map((c) => ({ value: c, label: c })),
              ]}
            />
            <Select
              label="Tampilkan"
              size="sm"
              value={String(assignLimit)}
              onChange={(e) => setAssignLimit(Number(e.target.value))}
              options={[
                { value: "20", label: "20 siswa" },
                { value: "50", label: "50 siswa" },
                { value: "100", label: "100 siswa" },
                { value: "0", label: "Semua" },
              ]}
            />
          </div>

          <TextInput
            label="Cari Siswa"
            placeholder="Ketik NIS atau nama..."
            size="sm"
            value={assignSearch}
            onChange={(e) => setAssignSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />

          <div className="flex items-center justify-between text-xs">
            <span className="text-text-muted">
              Menampilkan {visibleForAssign.length} dari {filteredForAssign.length} siswa:
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === filteredForAssign.length
                    ? []
                    : filteredForAssign.map((s) => s.id)
                )
              }
            >
              {selectedIds.length === filteredForAssign.length ? "Batal Pilih Semua" : "Pilih Semua"}
            </Button>
          </div>

          <div className="max-h-64 overflow-y-auto border border-border rounded-md divide-y divide-border">
            {visibleForAssign.map((s) => {
              const checked = selectedIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  className="flex items-center justify-between px-3 py-2 text-xs hover:bg-surface-subtle/50 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                        )
                      }
                    />
                    <span className="font-mono">{s.nis}</span>
                    <span className="font-semibold text-text">{s.full_name}</span>
                  </span>
                  <span className="text-text-muted">
                    {s.class_name} • {s.exam_room || "-"}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
}
