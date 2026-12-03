import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  BookOpen,
  DoorOpen,
  FileText,
  IdCard,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import { Badge, Button, ThemeToggle, WindowShell, type SidebarNavItem } from "../../components/ui";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  overview: { title: "Ringkasan Pelaksanaan", subtitle: "Pantauan peserta, ujian aktif, dan log pelanggaran" },
  students: { title: "Daftar Siswa", subtitle: "Kelola data peserta, import Excel, dan reset perangkat" },
  rooms: { title: "Ruang Ujian", subtitle: "Pembagian ruang dan penugasan peserta per ruang" },
  cards: { title: "Kartu Peserta", subtitle: "Pratinjau dan cetak kartu login siswa siap cetak A4" },
  reports: { title: "Berita Acara", subtitle: "Cetak berita acara pelaksanaan ujian per ruang/sesi" },
  exams: { title: "Ujian & Bank Soal", subtitle: "Jadwal ujian, token akses, dan manajemen butir soal" },
  scores: { title: "Nilai & Koreksi Esai", subtitle: "Rekap skor akhir, penilaian manual uraian, dan export Excel" },
  analysis: { title: "Analisis Butir Soal", subtitle: "Tingkat kesukaran dan distribusi jawaban A–E" },
  violations: { title: "Log Pelanggaran", subtitle: "Catatan aktivitas anti-nyontek peserta secara ter-throttle" },
  settings: { title: "Pengaturan Sekolah", subtitle: "Identitas sekolah, anti-nyontek, Exam Browser, dan akun staf" },
};

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings, staffSession, setStaffSession, isDemoMode, runtimeSource } = useApp();

  useEffect(() => {
    if (!staffSession) {
      navigate("/admin-login", { replace: true });
    }
  }, [staffSession, navigate]);

  if (!staffSession) return null;

  const isAdmin = staffSession.user.role === "admin";
  const pathPart = location.pathname.replace(/^\/admin\/?/, "").split("/")[0] || "overview";
  const activeKey = pathPart in PAGE_TITLES ? pathPart : "exams";
  const meta = PAGE_TITLES[activeKey] ?? PAGE_TITLES.overview;

  const allNavItems: (SidebarNavItem & { adminOnly?: boolean })[] = [
    { id: "overview", label: "Ringkasan", icon: <LayoutDashboard className="w-4 h-4" />, section: "Pemantauan" },
    { id: "violations", label: "Log Pelanggaran", icon: <ShieldAlert className="w-4 h-4" />, section: "Pemantauan" },
    { id: "students", label: "Daftar Siswa", icon: <Users className="w-4 h-4" />, section: "Peserta & Cetak" },
    { id: "rooms", label: "Ruang Ujian", icon: <DoorOpen className="w-4 h-4" />, section: "Peserta & Cetak" },
    { id: "cards", label: "Kartu Peserta", icon: <IdCard className="w-4 h-4" />, section: "Peserta & Cetak" },
    { id: "reports", label: "Berita Acara", icon: <FileText className="w-4 h-4" />, section: "Peserta & Cetak" },
    { id: "exams", label: "Ujian & Soal", icon: <BookOpen className="w-4 h-4" />, section: "Evaluasi", adminOnly: true },
    { id: "scores", label: "Nilai Ujian", icon: <Award className="w-4 h-4" />, section: "Evaluasi" },
    { id: "analysis", label: "Analisis Soal", icon: <BarChart3 className="w-4 h-4" />, section: "Evaluasi" },
    { id: "settings", label: "Pengaturan", icon: <Settings className="w-4 h-4" />, section: "Sistem", adminOnly: true },
  ];

  const navItems = allNavItems.filter((item) => isAdmin || !item.adminOnly);

  const handleSelectNav = (id: string) => {
    navigate(id === "overview" ? "/admin" : `/admin/${id}`);
  };

  const handleLogout = async () => {
    await cbtService.logoutStaff();
    setStaffSession(null);
    navigate("/admin-login", { replace: true });
  };

  return (
    <WindowShell
      title={meta.title}
      subtitle={meta.subtitle}
      brandName={settings?.school_name ?? "Moes CBT"}
      brandSubtitle={isAdmin ? "Panel Admin" : "Panel Pengawas"}
      brandLogoUrl={settings?.school_logo_url || "/moes-cbt-icon.png"}
      navItems={navItems}
      activeNavId={activeKey}
      onSelectNav={handleSelectNav}
      toolbarRight={
        <div className="flex items-center gap-2">
          {isDemoMode ? (
            <Badge variant="accent">Mode Demo</Badge>
          ) : runtimeSource === "local-server" ? (
            <Badge variant="success" dot>Server Offline LAN</Badge>
          ) : (
            <Badge variant="success" dot>Supabase Live</Badge>
          )}
          <Badge variant={isAdmin ? "success" : "warning"}>
            {isAdmin ? "Admin" : "Operator"}
          </Badge>
          <ThemeToggle />
        </div>
      }
      sidebarFooter={
        <div className="space-y-2.5">
          <div className="px-2 py-1.5 rounded-md bg-surface border border-border">
            <p className="text-xs font-bold text-text truncate">{staffSession.user.full_name}</p>
            <p className="text-[11px] text-text-muted truncate">{staffSession.user.email}</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => void handleLogout()}
            icon={<LogOut className="w-3.5 h-3.5" />}
          >
            Keluar
          </Button>
        </div>
      }
    >
      <Outlet />
    </WindowShell>
  );
}
