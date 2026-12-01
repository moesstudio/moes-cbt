import { test, expect } from "@playwright/test";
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
});
