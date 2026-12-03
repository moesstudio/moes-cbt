import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer, Search } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService, type StudentSortBy } from "../../services/cbtService";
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
  const [sortBy, setSortBy] = useState<StudentSortBy>("class_asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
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

  const sortedCards = useMemo(() => {
    const list = [...cards];
    list.sort((a, b) => {
      switch (sortBy) {
        case "name_asc":
          return a.full_name.localeCompare(b.full_name) || a.nis.localeCompare(b.nis);
        case "name_desc":
          return b.full_name.localeCompare(a.full_name) || a.nis.localeCompare(b.nis);
        case "nis_asc":
          return a.nis.localeCompare(b.nis, undefined, { numeric: true });
        case "nis_desc":
          return b.nis.localeCompare(a.nis, undefined, { numeric: true });
        case "room_asc":
          return (
            (a.exam_room || "zzz").localeCompare(b.exam_room || "zzz") ||
            a.full_name.localeCompare(b.full_name)
          );
        case "class_asc":
        default:
          return a.class_name.localeCompare(b.class_name) || a.full_name.localeCompare(b.full_name);
      }
    });
    return list;
  }, [cards, sortBy]);

  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(sortedCards.length / pageSize)) : 1;
  const currentPage = Math.min(page, totalPages);
  const visibleCards =
    pageSize > 0
      ? sortedCards.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : sortedCards;
  const startItem = sortedCards.length === 0 ? 0 : pageSize > 0 ? (currentPage - 1) * pageSize + 1 : 1;
  const endItem = pageSize > 0 ? Math.min(sortedCards.length, currentPage * pageSize) : sortedCards.length;

  return (
    <div className="space-y-6">
      <div className="mac-window p-4 flex flex-col gap-3 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <TextInput
            label="Cari Siswa"
            placeholder="NIS atau nama..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            leftIcon={<Search className="w-4 h-4" />}
            size="sm"
          />
          <Select
            label="Kelas"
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
            label="Ruang"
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
          <Select
            label="Urutkan"
            size="sm"
            value={sortBy}
            onChange={(e) => {
              setPage(1);
              setSortBy(e.target.value as StudentSortBy);
            }}
            options={[
              { value: "class_asc", label: "Kelas & Nama A–Z" },
              { value: "name_asc", label: "Nama Lengkap A–Z" },
              { value: "name_desc", label: "Nama Lengkap Z–A" },
              { value: "nis_asc", label: "NIS Terkecil" },
              { value: "nis_desc", label: "NIS Terbesar" },
              { value: "room_asc", label: "Ruang Ujian A–Z" },
            ]}
          />
          <Select
            label="Tampilkan"
            size="sm"
            value={String(pageSize)}
            onChange={(e) => {
              setPage(1);
              setPageSize(Number(e.target.value));
            }}
            options={[
              { value: "10", label: "10 kartu / halaman" },
              { value: "20", label: "20 kartu / halaman" },
              { value: "50", label: "50 kartu / halaman" },
              { value: "100", label: "100 kartu / halaman" },
              { value: "0", label: "Semua kartu" },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
          <span className="mac-tabular">
            Menampilkan <strong className="text-text">{startItem}–{endItem}</strong> dari{" "}
            <strong className="text-text">{sortedCards.length}</strong> kartu peserta
          </span>
          <Button
            size="sm"
            onClick={() => window.print()}
            disabled={sortedCards.length === 0}
            icon={<Printer className="w-4 h-4" />}
          >
            Cetak Kartu Peserta (A4)
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">
          Memuat kartu peserta...
        </div>
      ) : sortedCards.length === 0 ? (
        <div className="mac-window p-10 text-center text-sm text-text-muted">
          Tidak ada kartu peserta yang cocok dengan filter.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3">
            {visibleCards.map((c) => (
            <article
              key={c.id}
              className="mac-window p-4 border border-border space-y-3 break-inside-avoid print:rounded-none print:shadow-none"
            >
              <div className="pb-2 border-b border-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={settings?.school_logo_url || "/moes-cbt-icon.png"}
                    alt={`Logo ${settings?.school_name ?? "Moes CBT"}`}
                    className="w-7 h-7 rounded-sm object-cover border border-border shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase text-text truncate">
                      {settings?.school_name ?? "Moes CBT"}
                    </p>
                    <p className="text-[11px] text-text-muted truncate">
                      Kartu Peserta Ujian • TA {settings?.academic_year ?? "2026/2027"}
                    </p>
                  </div>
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

          {pageSize > 0 && totalPages > 1 && (
            <div className="mac-window px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted no-print">
              <span className="mac-tabular">
                Halaman <strong className="text-text">{currentPage}</strong> dari{" "}
                <strong className="text-text">{totalPages}</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  icon={<ChevronLeft className="w-3.5 h-3.5" />}
                >
                  Sebelumnya
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Berikutnya
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
