import { useState } from "react";
import {
  BookOpen,
  Check,
  FileSpreadsheet,
  Layers,
  LayoutGrid,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  CountdownTimer,
  DataTable,
  FileDropzone,
  FormulaToolbar,
  FullscreenGateOverlay,
  Modal,
  PasswordInput,
  QuestionNavigatorGrid,
  RichContentRenderer,
  SegmentedControl,
  Select,
  TextInput,
  ThemeToggle,
  WindowShell,
  type Column,
  type SidebarNavItem,
} from "../components/ui";

interface SampleStudent {
  id: string;
  nis: string;
  name: string;
  className: string;
  status: "active" | "locked" | "submitted";
  score: number;
}

const SAMPLE_STUDENTS: SampleStudent[] = [
  { id: "1", nis: "2026001", name: "Ahmad Fauzan", className: "XII IPA 1", status: "submitted", score: 92.5 },
  { id: "2", nis: "2026002", name: "Aisyah Putri Rahma", className: "XII IPA 1", status: "active", score: 0 },
  { id: "3", nis: "2026003", name: "Bagas Kurniawan", className: "XII IPA 2", status: "locked", score: 0 },
];

const COLOR_SWATCHES = [
  { token: "bg", cls: "bg-bg", desc: "Kanvas utama" },
  { token: "surface", cls: "bg-surface", desc: "Kartu & jendela" },
  { token: "surface-subtle", cls: "bg-surface-subtle", desc: "Track & inset" },
  { token: "sidebar", cls: "bg-sidebar", desc: "Sidebar vibrancy" },
  { token: "text", cls: "bg-text", desc: "Teks utama (AAA)" },
  { token: "text-muted", cls: "bg-text-muted", desc: "Label sekunder (AA)" },
  { token: "accent", cls: "bg-accent", desc: "Aksi utama (AA)" },
  { token: "accent-soft", cls: "bg-accent-soft", desc: "Sorotan aktif" },
  { token: "success", cls: "bg-success", desc: "Status berhasil" },
  { token: "warning", cls: "bg-warning", desc: "Peringatan / Ragu" },
  { token: "danger", cls: "bg-danger", desc: "Pelanggaran / Hapus" },
  { token: "border", cls: "bg-border", desc: "Garis pembatas 1px" },
];

export function DesignSystemPage() {
  const [navId, setNavId] = useState("overview");
  const [segment, setSegment] = useState<"all" | "active" | "done">("all");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [currentQ, setCurrentQ] = useState(1);
  const [richDraft, setRichDraft] = useState(
    "Hitunglah nilai integral berikut:\n$$\\int_{0}^{2} (3x^2 + 2x)\\,dx$$\n\nTeks Arab RTL:\nبِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\n\nAksara Jawa:\nꦲꦤꦕꦫꦏ ꦢꦠꦱꦮꦭ"
  );
  const [pickedFile, setPickedFile] = useState<string>("");

  const navItems: SidebarNavItem[] = [
    { id: "overview", label: "Tokens & Fondasi", icon: <Palette className="w-4 h-4" />, section: "Design System" },
    { id: "controls", label: "Kontrol & Input", icon: <Layers className="w-4 h-4" />, section: "Design System" },
    { id: "exam-ui", label: "Primitif Ujian", icon: <BookOpen className="w-4 h-4" />, section: "CBT Modules", badge: "6" },
    { id: "table", label: "Data & Tabel", icon: <Users className="w-4 h-4" />, section: "CBT Modules" },
  ];

  const columns: Column<SampleStudent>[] = [
    { key: "nis", header: "NIS", render: (r) => <span className="font-mono mac-tabular text-xs">{r.nis}</span> },
    { key: "name", header: "Nama Siswa", render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: "class", header: "Kelas", render: (r) => r.className },
    {
      key: "status",
      header: "Status",
      render: (r) =>
        r.status === "submitted" ? (
          <Badge variant="success" dot>Selesai</Badge>
        ) : r.status === "locked" ? (
          <Badge variant="danger" dot>Terkunci</Badge>
        ) : (
          <Badge variant="accent" dot>Mengerjakan</Badge>
        ),
    },
    {
      key: "score",
      header: "Nilai",
      align: "right",
      render: (r) => <span className="font-semibold mac-tabular">{r.score > 0 ? r.score : "—"}</span>,
    },
  ];

  const navQuestions = Array.from({ length: 15 }, (_, idx) => ({
    id: `q-${idx + 1}`,
    answered: idx < 6 || idx === 8,
    flagged: idx === 3 || idx === 7,
  }));

  return (
    <WindowShell
      title="Moes CBT — Modern macOS Design System"
      subtitle="Pratinjau terisolasi untuk token warna, tipografi, kontrol, dan primitif ruang ujian (/design)"
      brandName="Moes CBT"
      brandSubtitle="Design System v1.0"
      navItems={navItems}
      activeNavId={navId}
      onSelectNav={setNavId}
      toolbarRight={
        <div className="flex items-center gap-2">
          <Badge variant="success" dot>28 Pairs WCAG AA</Badge>
          <Button size="sm" variant="secondary" onClick={() => setModalOpen(true)}>
            Buka Sheet
          </Button>
          <ThemeToggle />
        </div>
      }
      sidebarFooter={
        <div className="p-2.5 rounded-md bg-surface border border-border text-xs space-y-1">
          <p className="font-semibold text-text flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-success" />
            Clean-Room UI
          </p>
          <p className="text-text-muted leading-snug">
            Semua komponen memakai semantic tokens tanpa raw hex.
          </p>
        </div>
      }
    >
      <div className="space-y-8">
        {/* Hero Intro */}
        <section className="mac-window p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="accent">Modern macOS UI</Badge>
              <Badge variant="neutral">Tailwind v4</Badge>
            </div>
            <h2 className="text-xl font-bold text-text tracking-tight">
              Windowed Clarity & Translucent Calm
            </h2>
            <p className="text-sm text-text-muted max-w-2xl">
              Dirancang agar siswa nyaman membaca soal berdurasi panjang di kanvas netral dan admin mudah memantau ribuan data lewat panel bergaya desktop modern.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" onClick={() => setGateOpen(true)}>
              Uji Overlay Fullscreen
            </Button>
            <Button icon={<Sparkles className="w-4 h-4" />} onClick={() => setConfirmOpen(true)}>
              Uji Dialog Konfirmasi
            </Button>
          </div>
        </section>

        {/* Color Tokens */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-text">1. Token Warna Semantik</h3>
              <span className="text-xs text-text-muted">WCAG 2.2 AA/AAA terverifikasi (Light & Dark Mode)</span>
            </div>
            <ThemeToggle variant="segmented" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {COLOR_SWATCHES.map((sw) => (
              <div key={sw.token} className="mac-window p-3 space-y-2">
                <div className={`h-12 rounded-md border border-border ${sw.cls}`} />
                <div>
                  <p className="text-xs font-bold font-mono text-text">{sw.token}</p>
                  <p className="text-[11px] text-text-muted">{sw.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Buttons, Inputs, Segmented Control & Badges */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="mac-window p-5 space-y-5">
            <h3 className="text-base font-bold text-text">2. Button, Segmented Control & Badges</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={<Check className="w-4 h-4" />}>Simpan Ujian</Button>
              <Button variant="secondary">Batal</Button>
              <Button variant="ghost">Pratinjau</Button>
              <Button variant="success">Kumpulkan</Button>
              <Button variant="danger">Reset Kunci</Button>
              <Button variant="primary" loading>Memproses</Button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted">Segmented Control</p>
              <SegmentedControl
                value={segment}
                onChange={setSegment}
                items={[
                  { value: "all", label: "Semua (120)", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                  { value: "active", label: "Aktif (45)" },
                  { value: "done", label: "Selesai (75)" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted">Status Pills & Alerts</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="neutral">Draft</Badge>
                <Badge variant="accent" dot>Aktif</Badge>
                <Badge variant="success" dot>Selesai</Badge>
                <Badge variant="warning" dot>Ragu-ragu</Badge>
                <Badge variant="danger" dot>Diskualifikasi</Badge>
              </div>
              <AlertBanner variant="info" title="Auto-save Aktif">
                Jawaban tersimpan otomatis secara lokal dan disinkronkan saat berpindah nomor.
              </AlertBanner>
              <AlertBanner variant="danger" title="Peringatan Anti-Nyontek">
                Terdeteksi berpindah tab sebanyak 1 dari 3 batas maksimal.
              </AlertBanner>
            </div>
          </div>

          <div className="mac-window p-5 space-y-4">
            <h3 className="text-base font-bold text-text">3. Form Inputs & File Dropzone</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="NIS Siswa"
                placeholder="Contoh: 2026001"
                leftIcon={<Search className="w-4 h-4" />}
                helperText="Masukkan NIS tanpa spasi"
              />
              <PasswordInput
                label="PIN Ujian"
                defaultValue="123456"
                helperText="Minimal 6 digit"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Filter Kelas"
                options={[
                  { value: "all", label: "Semua Kelas" },
                  { value: "12a1", label: "XII IPA 1" },
                  { value: "12a2", label: "XII IPA 2" },
                ]}
              />
              <TextInput
                label="Token Ujian (Contoh Error)"
                defaultValue="SALAH"
                error="Token ujian tidak sesuai atau sudah tidak aktif."
              />
            </div>
            <FileDropzone
              label={pickedFile ? `File dipilih: ${pickedFile}` : "Seret file Word (.docx) atau Excel (.xlsx) ke sini"}
              helperText="Klik atau seret file soal untuk import otomatis beserta gambar"
              accept=".docx,.xlsx"
              onFileSelected={(file) => setPickedFile(file.name)}
            />
          </div>
        </section>

        {/* Exam Room Primitives: RichContent + FormulaToolbar + Inspector */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-text">
              4. Primitif Ruang Ujian (Inspector, Timer, Formula & Rich Content)
            </h3>
            <div className="flex items-center gap-2">
              <CountdownTimer secondsRemaining={3420} />
              <CountdownTimer secondsRemaining={240} />
              <CountdownTimer secondsRemaining={42} />
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-5 items-start">
            <div className="flex-1 w-full mac-window p-5 space-y-4">
              <FormulaToolbar
                onInsert={(snippet) => setRichDraft((prev) => `${prev}\n${snippet}`)}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-text-muted">
                    Editor Konten Soal (KaTeX + Arab RTL + Aksara Jawa)
                  </label>
                  <textarea
                    rows={7}
                    value={richDraft}
                    onChange={(e) => setRichDraft(e.target.value)}
                    className="w-full p-3 rounded-md bg-surface border border-border-input text-sm font-mono text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-text-muted block">
                    Pratinjau Render Aman (DOMPurify + KaTeX)
                  </span>
                  <div className="p-3.5 rounded-md bg-surface-subtle/50 border border-border min-h-[170px]">
                    <RichContentRenderer content={richDraft} />
                  </div>
                </div>
              </div>
            </div>

            <QuestionNavigatorGrid
              items={navQuestions}
              currentIndex={currentQ}
              onSelect={setCurrentQ}
            />
          </div>
        </section>

        {/* Server-Paginated DataTable */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-text">
              5. DataTable dengan Server-Side Pagination
            </h3>
            <Button size="sm" variant="secondary" icon={<FileSpreadsheet className="w-4 h-4" />}>
              Export Excel
            </Button>
          </div>
          <DataTable
            columns={columns}
            data={SAMPLE_STUDENTS}
            rowKey={(r) => r.id}
            page={page}
            pageSize={25}
            totalCount={1240}
            onPageChange={setPage}
          />
        </section>
      </div>

      {/* macOS Sheet Modal Demo */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Pengaturan Ujian Baru"
        subtitle="Contoh macOS Sheet Dialog dengan backdrop blur dan keyboard Escape."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Tutup</Button>
            <Button onClick={() => setModalOpen(false)}>Simpan</Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextInput label="Judul Ujian" placeholder="Penilaian Akhir Semester Ganjil" />
          <Select
            label="Target Kelas"
            options={[
              { value: "Semua", label: "Semua Kelas" },
              { value: "XII IPA 1", label: "XII IPA 1" },
            ]}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        title="Kumpulkan Ujian Sekarang?"
        message="Pastikan seluruh jawaban telah terisi. Setelah dikumpulkan, jawaban tidak dapat diubah kembali."
        confirmLabel="Ya, Kumpulkan"
      />

      <FullscreenGateOverlay
        open={gateOpen}
        onActivate={() => setGateOpen(false)}
      />
    </WindowShell>
  );
}
