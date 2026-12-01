import { test, expect } from "@playwright/test";
import * as XLSX from "xlsx";
import { attachErrorGuards, loginAsStaff, resetBrowserSession } from "./helpers";

test.describe("F07-F10 Admin Exams, Grading, Analysis, Reports & Operator RBAC", () => {
  test.beforeEach(async ({ page }) => {
    await resetBrowserSession(page);
  });

  test("F07-H1 create exam and add KaTeX question", async ({ page }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Ujian & Soal" }).click();

    await page.getByRole("button", { name: "Buat Ujian Baru" }).click();
    await page.getByLabel("Judul Ujian").fill("Ujian Uji E2E Kimia");
    await page.getByLabel("Mata Pelajaran").fill("Kimia");
    await page.getByRole("button", { name: "Simpan Ujian" }).click();

    const examRow = page.locator("tr", { hasText: "Ujian Uji E2E Kimia" });
    await expect(examRow).toBeVisible();
    await examRow.getByRole("button", { name: "Kelola Soal" }).click();

    await page.getByRole("button", { name: "Tambah Soal" }).click();
    await page.getByRole("tab", { name: "Kimia" }).click();
    await page.getByRole("button", { name: "Air (H₂O)" }).click();

    const editorTextarea = page.locator("textarea").first();
    await editorTextarea.fill("Rumus kimia air adalah $\\ce{H2O}$.");
    await page.getByLabel("Opsi A").fill("Benar");
    await page.getByLabel("Opsi B").fill("Salah");
    await page.getByRole("button", { name: "Simpan Soal" }).click();

    await expect(page.getByText(/Rumus kimia air adalah/i)).toBeVisible();

    assertNoErrors();
  });

  test("F08-H1 & F09-H1 grade essay score, view item analysis, and view Berita Acara", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");

    // F08-H1 Scores & Essay Grading
    await page.getByRole("button", { name: "Nilai Ujian" }).click();
    const attemptRow = page.locator("tr", { hasText: "Aisyah Putri Rahma" });
    await expect(attemptRow).toBeVisible();
    await attemptRow.getByRole("button", { name: "Detail / Koreksi" }).click();

    await expect(
      page.getByRole("heading", { name: /Detail Jawaban: Aisyah Putri Rahma/i })
    ).toBeVisible();
    await page.getByRole("button", { name: "Simpan Koreksi Esai" }).click();
    await expect(
      page.getByText(/Nilai akhir diperbarui menjadi/i)
    ).toBeVisible();

    // F09-H1 Analysis & Berita Acara
    await page.getByRole("button", { name: "Analisis Soal" }).click();
    await expect(
      page.getByText(/Total Sampel Peserta Selesai:/i)
    ).toBeVisible();

    await page.getByRole("button", { name: "Berita Acara" }).click();
    await expect(
      page.getByRole("heading", {
        name: "BERITA ACARA PELAKSANAAN UJIAN CBT",
      })
    ).toBeVisible();

    assertNoErrors();
  });

  test("F10-H1, F10-N1 & F10-N2 operator RBAC enforcement and admin self-protection", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    // F10-N2 Admin cannot deactivate or demote themselves
    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Pengaturan" }).click();
    await page.getByRole("tab", { name: "Akun Staf & Sandi" }).click();
    const selfDisableBtn = page.getByRole("button", { name: "Nonaktifkan" }).first();
    await expect(selfDisableBtn).toBeDisabled();

    // Logout & login as Operator
    await page.getByRole("button", { name: "Keluar" }).click();
    await loginAsStaff(page, "pengawas@moescbt.local", "pengawas123");
    await expect(
      page.getByRole("heading", { name: "Ringkasan Pelaksanaan" })
    ).toBeVisible();

    // F10-H1 Operator sidebar hides admin-only menus
    await expect(page.getByRole("button", { name: "Ujian & Soal" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pengaturan" })).toHaveCount(0);

    // Operator can view Log Pelanggaran
    await page.getByRole("button", { name: "Log Pelanggaran" }).click();
    await expect(page.getByText("Keluar Fullscreen")).toBeVisible();

    // F10-N1 Direct access to admin routes is blocked
    await page.goto("/#/admin/settings");
    await expect(page.getByText("Akses Ditolak")).toBeVisible();

    await page.goto("/#/admin/exams");
    await expect(page.getByText("Akses Terbatas")).toBeVisible();

    assertNoErrors();
  });

  test("Admin duplicates exam and Staff reopens locked student attempt", async ({ page }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");

    // Duplicate first exam
    await page.getByRole("button", { name: "Ujian & Soal" }).click();
    const firstDuplicateBtn = page.getByRole("button", { name: /^Duplikat /i }).first();
    await expect(firstDuplicateBtn).toBeVisible();
    await firstDuplicateBtn.click();
    await expect(page.getByText(/\(Salinan\)/i).first()).toBeVisible();

    // Reopen a completed attempt on Nilai Ujian
    await page.getByRole("button", { name: "Nilai Ujian" }).click();
    const attemptRow = page.locator("tr", { hasText: "Aisyah Putri Rahma" });
    await expect(attemptRow).toBeVisible();
    await attemptRow.getByRole("button", { name: "Buka Kunci" }).click();

    await expect(
      page.getByRole("heading", { name: "Buka Kunci & Lanjutkan Ujian" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Buka Kunci Sesi" }).click();
    await expect(
      page.getByText("Sesi siswa dibuka kembali dan dapat melanjutkan ujian.")
    ).toBeVisible();
    await expect(attemptRow.getByText("Berjalan", { exact: true })).toBeVisible();

    assertNoErrors();
  });

  test("Questions page provides Export/Blanko Excel and Word/Excel templates in import modals", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Ujian & Soal" }).click();
    await page.getByRole("button", { name: "Kelola Soal" }).first().click();

    await expect(page.getByRole("button", { name: "Export / Blanko Excel" })).toBeVisible();

    await page.getByRole("button", { name: "Import Word (.docx)" }).click();
    await expect(
      page.getByRole("button", { name: "Download Template Word (.docx)" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Tutup jendela dialog" }).click();

    await page.getByRole("button", { name: "Import Excel" }).click();
    await expect(
      page.getByRole("button", { name: "Download Template Excel (.xlsx)" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Tutup jendela dialog" }).click();

    assertNoErrors();
  });

  test("Exam modal validates schedule and supports Target Kelas quick chips", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Ujian & Soal" }).click();

    await page.getByRole("button", { name: "Buat Ujian Baru" }).click();
    await page.getByLabel("Judul Ujian").fill("Ujian Terjadwal E2E");
    await page.getByLabel("Mata Pelajaran").fill("Fisika");

    // Toggle quick class chip
    await page.getByRole("button", { name: "XII IPA 1" }).click();
    await expect(page.getByLabel("Target Kelas")).toHaveValue("XII IPA 1");

    // Invalid schedule (end <= start) rejected
    await page.getByLabel("Jadwal Mulai (Opsional)").fill("2026-12-10T09:00");
    await page.getByLabel("Jadwal Selesai (Opsional)").fill("2026-12-10T08:00");
    await page.getByRole("button", { name: "Simpan Ujian" }).click();
    await expect(
      page.getByText("Jadwal selesai harus lebih besar dari jadwal mulai.")
    ).toBeVisible();

    // Valid schedule saves and appears in list
    await page.getByLabel("Jadwal Selesai (Opsional)").fill("2026-12-10T11:00");
    await page.getByRole("button", { name: "Simpan Ujian" }).click();

    const row = page.locator("tr", { hasText: "Ujian Terjadwal E2E" });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Kelas: XII IPA 1");

    assertNoErrors();
  });

  test("Exam-level weight syncs to Questions and No|Jenis|Isi|Jawaban Excel import works", async ({
    page,
  }) => {
    const assertNoErrors = attachErrorGuards(page);

    await loginAsStaff(page, "admin@moescbt.local", "admin123");
    await page.getByRole("button", { name: "Ujian & Soal" }).click();

    await page.getByRole("button", { name: "Buat Ujian Baru" }).click();
    await page.getByLabel("Judul Ujian").fill("PSAS PAI E2E");
    await page.getByLabel("Mata Pelajaran").fill("PAI");
    await page.getByLabel("Bobot per Soal").fill("2.5");
    await page.getByRole("button", { name: "Simpan Ujian" }).click();

    const examRow = page.locator("tr", { hasText: "PSAS PAI E2E" });
    await expect(examRow).toBeVisible();
    await expect(examRow).toContainText("Bobot: 2.5");
    await examRow.getByRole("button", { name: "Kelola Soal" }).click();

    await expect(page.getByText(/Bobot per soal:\s*2\.5/i)).toBeVisible();

    // Verify per-question modal no longer has Bobot Nilai field
    await page.getByRole("button", { name: "Tambah Soal" }).click();
    await expect(page.getByLabel("Bobot Nilai")).toHaveCount(0);
    await page.getByRole("button", { name: "Batal" }).click();

    // Build exact user table format (.xlsx buffer) with merged-cell-like No placement
    const aoa = [
      ["Form Import Soal Pilihan Ganda berdasarkan Topik yang dipilih"],
      ["Jawaban diisi dengan angka 1 untuk jawaban benar, 0 untuk jawaban salah"],
      ["Cell yang berwarna kuning tidak perlu diisi"],
      ["No", "Jenis", "Isi", "Jawaban"],
      ["", "SOAL", "Berdasarkan prinsip Q.S. Al-Maidah: 8, langkah tepat adalah...", ""],
      ["", "JAWABAN", "Memberi nilai seimbang karena solidaritas", 0],
      [1, "JAWABAN", "Memperpanjang tenggat waktu revisi", 0],
      ["", "JAWABAN", "Mengundurkan diri dari kursi juri", 0],
      ["", "JAWABAN", "Menilai karya sesuai rubrik teknis secara objektif", 1],
      ["", "JAWABAN", "Menambahkan poin tambahan sepihak", 0],
      ["", "SOAL", "Pilih dua hukum tajwid yang tepat pada lafal قَوْمٍ عَلَىٰ:", ""],
      ["", "JAWABAN", "Izhar Halqi pada tanwin bertemu ain", 1],
      [2, "JAWABAN", "Ikhfa Haqiqi pada mim sukun", 0],
      ["", "JAWABAN", "Idgham Bilaghunnah pada أَلَّا", 1],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Soal");
    const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await page.getByRole("button", { name: "Import Excel" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "soal-pai.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: xlsxBuf,
    });

    await expect(page.getByText("2 soal berhasil diimpor.")).toBeVisible();
    await expect(page.getByText(/Q\.S\. Al-Maidah: 8/i)).toBeVisible();
    await expect(page.getByText("Kunci: D")).toBeVisible();
    await expect(page.getByText("Kunci: A, C")).toBeVisible();
    await expect(page.getByText("Bobot: 2.5").first()).toBeVisible();

    assertNoErrors();
  });
});
