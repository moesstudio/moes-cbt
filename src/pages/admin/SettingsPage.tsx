import { useCallback, useEffect, useState } from "react";
import { Image as ImageIcon, ShieldCheck } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { cbtService } from "../../services/cbtService";
import type { StaffProfile, StaffRole } from "../../types/cbt";
import { compressImageToWebp } from "../../utils/media";
import {
  AlertBanner,
  Badge,
  Button,
  PasswordInput,
  SegmentedControl,
  Select,
  TextInput,
} from "../../components/ui";

type SettingsTab = "school" | "security" | "staff";

export function SettingsPage() {
  const { settings, staffSession, refreshSettings, showToast } = useApp();
  const isAdmin = staffSession?.user.role === "admin";

  const [tab, setTab] = useState<SettingsTab>("school");
  const [schoolName, setSchoolName] = useState(settings?.school_name ?? "");
  const [academicYear, setAcademicYear] = useState(settings?.academic_year ?? "");
  const [tagline, setTagline] = useState(settings?.school_tagline ?? "");
  const [logoUrl, setLogoUrl] = useState(settings?.school_logo_url ?? "");

  const [antiCheat, setAntiCheat] = useState(settings?.anti_cheat_enabled ?? true);
  const [requireFs, setRequireFs] = useState(settings?.require_fullscreen ?? false);
  const [detectTab, setDetectTab] = useState(settings?.detect_tab_switch ?? true);
  const [blockCopy, setBlockCopy] = useState(settings?.block_copy_paste ?? true);
  const [restrictBrowser, setRestrictBrowser] = useState(
    settings?.restrict_exam_browser ?? false
  );
  const [allowedAgents, setAllowedAgents] = useState(
    settings?.allowed_browser_agents ?? "SafeExamBrowser, SEB, ExamBrowser"
  );
  const [saving, setSaving] = useState(false);

  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!isAdmin) return;
    setStaffList(await cbtService.listStaffProfiles());
  }, [isAdmin]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    if (!settings) return;
    setSchoolName(settings.school_name);
    setAcademicYear(settings.academic_year);
    setTagline(settings.school_tagline);
    setLogoUrl(settings.school_logo_url);
    setAntiCheat(settings.anti_cheat_enabled);
    setRequireFs(settings.require_fullscreen);
    setDetectTab(settings.detect_tab_switch);
    setBlockCopy(settings.block_copy_paste);
    setRestrictBrowser(settings.restrict_exam_browser);
    setAllowedAgents(settings.allowed_browser_agents);
  }, [settings]);

  if (!isAdmin) {
    return (
      <AlertBanner variant="danger" title="Akses Ditolak">
        Hanya Administrator Utama yang dapat mengubah pengaturan sistem dan akun staf.
      </AlertBanner>
    );
  }

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      await cbtService.updateSchoolSettings({
        school_name: schoolName.trim(),
        academic_year: academicYear.trim(),
        school_tagline: tagline.trim(),
        school_logo_url: logoUrl,
        anti_cheat_enabled: antiCheat,
        require_fullscreen: requireFs,
        detect_tab_switch: detectTab,
        block_copy_paste: blockCopy,
        restrict_exam_browser: restrictBrowser,
        allowed_browser_agents: allowedAgents,
      });
      await refreshSettings();
      showToast("Pengaturan sekolah berhasil disimpan.", "success");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    const webp = await compressImageToWebp(file, 512, 0.85);
    const url = await cbtService.uploadMedia(webp, `school-logo-${Date.now()}.webp`);
    setLogoUrl(url);
    showToast("Logo sekolah diunggah (klik Simpan Pengaturan untuk menerapkan).", "info");
  };

  const handlePasswordChange = async () => {
    setSavingPw(true);
    try {
      await cbtService.changeStaffPassword(newPassword);
      setNewPassword("");
      showToast("Kata sandi admin berhasil diperbarui.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengubah kata sandi.", "danger");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="space-y-5">
      <SegmentedControl<SettingsTab>
        value={tab}
        onChange={setTab}
        items={[
          { value: "school", label: "Identitas Sekolah" },
          { value: "security", label: "Anti-Nyontek & Browser" },
          { value: "staff", label: "Akun Staf & Sandi" },
        ]}
      />

      {tab === "school" && (
        <section className="mac-window p-6 space-y-4 max-w-2xl">
          <h2 className="text-base font-bold text-text">Profil Sekolah</h2>
          <TextInput label="Nama Sekolah / Instansi" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
          <TextInput label="Tahun Ajaran" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
          <TextInput label="Tagline Portal" value={tagline} onChange={(e) => setTagline(e.target.value)} />

          <div className="flex items-center gap-4">
            {logoUrl && (
              <img src={logoUrl} alt="Logo Sekolah" className="w-14 h-14 rounded-md border border-border object-cover" />
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-surface-subtle border border-border text-xs font-semibold cursor-pointer hover:bg-accent-soft">
              <ImageIcon className="w-4 h-4" />
              Unggah Logo Sekolah (WebP)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) void handleLogoUpload(e.target.files[0]);
                }}
              />
            </label>
          </div>

          <Button loading={saving} onClick={() => void handleSaveSettings()}>
            Simpan Pengaturan Sekolah
          </Button>
        </section>
      )}

      {tab === "security" && (
        <section className="mac-window p-6 space-y-4 max-w-2xl">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-success" />
            <h2 className="text-base font-bold text-text">Kebijakan Anti-Nyontek & Exam Browser</h2>
          </div>

          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={antiCheat} onChange={(e) => setAntiCheat(e.target.checked)} />
              <span>Aktifkan sistem pengawasan anti-nyontek</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={requireFs} onChange={(e) => setRequireFs(e.target.checked)} />
              <span>Wajibkan mode layar penuh (Fullscreen)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={detectTab} onChange={(e) => setDetectTab(e.target.checked)} />
              <span>Deteksi perpindahan tab atau kehilangan fokus window</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={blockCopy} onChange={(e) => setBlockCopy(e.target.checked)} />
              <span>Blokir klik kanan, copy-paste, dan shortcut DevTools</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer pt-2">
              <input type="checkbox" checked={restrictBrowser} onChange={(e) => setRestrictBrowser(e.target.checked)} />
              <span className="font-semibold">Batasi ujian hanya lewat Exam Browser resmi</span>
            </label>
          </div>

          <TextInput
            label="Daftar User-Agent Exam Browser yang Diizinkan (pisahkan koma)"
            value={allowedAgents}
            onChange={(e) => setAllowedAgents(e.target.value)}
            helperText="Jangan memasukkan '; wv)' agar browser dalam aplikasi (WA/Telegram) tetap terblokir."
          />

          <Button loading={saving} onClick={() => void handleSaveSettings()}>
            Simpan Kebijakan Keamanan
          </Button>
        </section>
      )}

      {tab === "staff" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="mac-window p-6 space-y-4">
            <h2 className="text-base font-bold text-text">Daftar Akun Staf (RBAC)</h2>
            <div className="space-y-3">
              {staffList.map((st) => (
                <div
                  key={st.id}
                  className="p-3.5 rounded-md bg-surface-subtle/60 border border-border flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text truncate">{st.full_name}</p>
                    <p className="text-xs text-text-muted truncate">{st.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      size="sm"
                      value={st.role}
                      disabled={st.id === staffSession.user.id}
                      onChange={async (e) => {
                        try {
                          await cbtService.updateStaffRole(
                            st.id,
                            e.target.value as StaffRole,
                            staffSession.user.id
                          );
                          await loadStaff();
                          showToast("Role staf diperbarui.", "success");
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : "Gagal ubah role.", "danger");
                        }
                      }}
                      options={[
                        { value: "admin", label: "Admin" },
                        { value: "operator", label: "Operator" },
                      ]}
                    />
                    <Button
                      size="sm"
                      variant={st.is_active ? "secondary" : "primary"}
                      disabled={st.id === staffSession.user.id}
                      onClick={async () => {
                        try {
                          await cbtService.toggleStaffActive(
                            st.id,
                            !st.is_active,
                            staffSession.user.id
                          );
                          await loadStaff();
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : "Gagal ubah status.", "danger");
                        }
                      }}
                    >
                      {st.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                    <Badge variant={st.is_active ? "success" : "neutral"}>
                      {st.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="mac-window p-6 space-y-4 h-fit">
            <h2 className="text-base font-bold text-text">Ganti Kata Sandi Saya</h2>
            <PasswordInput
              label="Kata Sandi Baru"
              placeholder="Minimal 6 karakter"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button loading={savingPw} onClick={() => void handlePasswordChange()}>
              Perbarui Kata Sandi
            </Button>
          </section>
        </div>
      )}
    </div>
  );
}
