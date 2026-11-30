import { useCallback, useEffect, useState } from "react";
import { DoorOpen, Users } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { Student } from "../../types/cbt";
import { Badge, Button, Modal, Select, TextInput } from "../../components/ui";

export function RoomsPage() {
  const { staffSession, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [targetRoom, setTargetRoom] = useState("Ruang 01");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cbtService.listStudents({ page: 1, pageSize: 1000 });
      setStudents(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const classes = Array.from(new Set(students.map((s) => s.class_name))).sort();
  const roomGroups = students.reduce<Record<string, Student[]>>((acc, s) => {
    const key = s.exam_room || "Belum Ditugaskan";
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});

  const filteredForAssign = students.filter(
    (s) => !classFilter || s.class_name === classFilter
  );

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
      <div className="mac-window p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-text">Distribusi Ruang Ujian</h2>
          <p className="text-xs text-text-muted">
            Kelompokkan peserta per ruang untuk pencetakan Kartu Peserta & Berita Acara.
          </p>
        </div>
        {isAdmin && (
          <Button
            size="sm"
            onClick={() => {
              setSelectedIds([]);
              setAssignOpen(true);
            }}
            icon={<DoorOpen className="w-4 h-4" />}
          >
            Atur Ruang Siswa
          </Button>
        )}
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
                  <div className="pt-2 border-t border-border text-xs text-text-muted max-h-32 overflow-y-auto space-y-1">
                    {list.slice(0, 6).map((s) => (
                      <p key={s.id} className="truncate">
                        {s.nis} — {s.full_name}
                      </p>
                    ))}
                    {list.length > 6 && (
                      <p className="font-semibold text-text">+{list.length - 6} siswa lainnya</p>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Nama Ruang Tujuan"
              placeholder="Ruang 01 / Lab Komputer A"
              value={targetRoom}
              onChange={(e) => setTargetRoom(e.target.value)}
            />
            <Select
              label="Filter Kelas"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              options={[
                { value: "", label: "Semua Kelas" },
                ...classes.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-text-muted">Pilih siswa yang akan dimasukkan ke ruang ini:</span>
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
            {filteredForAssign.map((s) => {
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
