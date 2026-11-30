import { useCallback, useEffect, useState } from "react";
import { Printer, Search } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { StudentCard } from "../../types/cbt";
import { Button, Select, TextInput } from "../../components/ui";

export function CardsPage() {
  const { settings } = useApp();
  const [cards, setCards] = useState<StudentCard[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);
  const [classFilter, setClassFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadMeta = useCallback(async () => {
    const meta = await cbtService.listDistinctClassesAndRooms();
    setClasses(meta.classes);
    setRooms(meta.rooms);
  }, []);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const list = await cbtService.getStudentCards({
        className: classFilter || undefined,
        examRoom: roomFilter || undefined,
        search: search || undefined,
      });
      setCards(list);
    } finally {
      setLoading(false);
    }
  }, [classFilter, roomFilter, search]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  return (
    <div className="space-y-6">
      <div className="mac-window p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <TextInput
            label="Cari Siswa"
            placeholder="NIS atau nama..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            size="sm"
          />
          <Select
            label="Kelas"
            size="sm"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            options={[
              { value: "", label: "Semua Kelas" },
              ...classes.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Select
            label="Ruang"
            size="sm"
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            options={[
              { value: "", label: "Semua Ruang" },
              ...rooms.map((r) => ({ value: r, label: r })),
            ]}
          />
        </div>

        <Button
          size="sm"
          onClick={() => window.print()}
          disabled={cards.length === 0}
          icon={<Printer className="w-4 h-4" />}
        >
          Cetak Kartu Peserta (A4)
        </Button>
      </div>

      {loading ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">
          Memuat kartu peserta...
        </div>
      ) : cards.length === 0 ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">
          Tidak ada kartu peserta yang cocok dengan filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3">
          {cards.map((c) => (
            <article
              key={c.id}
              className="mac-window p-4 border border-border space-y-3 break-inside-avoid print:rounded-none print:shadow-none"
            >
              <div className="pb-2 border-b border-border flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase text-text">
                    {settings?.school_name ?? "Moes CBT"}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    Kartu Peserta Ujian • TA {settings?.academic_year ?? "2026/2027"}
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-sm bg-surface-subtle border border-border">
                  {c.exam_room || "Umum"}
                </span>
              </div>

              <div className="grid grid-cols-[92px_1fr] gap-y-1 text-xs">
                <span className="text-text-muted">Nama Lengkap</span>
                <span className="font-bold text-text">: {c.full_name}</span>

                <span className="text-text-muted">Kelas</span>
                <span className="font-medium text-text">: {c.class_name}</span>

                <span className="text-text-muted">NIS / Login</span>
                <span className="font-mono font-bold text-text mac-tabular">: {c.nis}</span>

                <span className="text-text-muted">PIN Akses</span>
                <span className="font-mono font-bold text-accent mac-tabular">: {c.pin}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
